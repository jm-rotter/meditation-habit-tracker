package com.jmrotter.calmhabits;

import android.Manifest;
import android.content.ContentUris;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

/**
 * Read-only calendar for "Now & next": today's event instances from CalendarContract.Instances.
 * Nothing is stored or sent anywhere; the web side keeps events in memory only (src/calendar.js).
 * JS: status() -> { granted }, events({ from, to }) -> { events: [{ id, title, start, end, allDay, color }] },
 * plus Capacitor's built-in requestPermissions({ permissions: ['calendar'] }).
 */
@CapacitorPlugin(
    name = "Calendar",
    permissions = { @Permission(alias = "calendar", strings = { Manifest.permission.READ_CALENDAR }) }
)
public class CalendarPlugin extends Plugin {
    private static final int MAX = 100;
    private static final long MAX_SPAN = 7L * 24 * 3600 * 1000;

    private static final String[] COLS = {
        CalendarContract.Instances._ID,
        CalendarContract.Instances.TITLE,
        CalendarContract.Instances.BEGIN,
        CalendarContract.Instances.END,
        CalendarContract.Instances.ALL_DAY,
        CalendarContract.Instances.DISPLAY_COLOR,
    };
    // visible calendars only; skip cancelled events and ones the user declined (they don't block time)
    private static final String WHERE =
        CalendarContract.Instances.VISIBLE + " = 1 AND "
        + "(" + CalendarContract.Instances.STATUS + " IS NULL OR " + CalendarContract.Instances.STATUS + " != " + CalendarContract.Events.STATUS_CANCELED + ") AND "
        + "(" + CalendarContract.Instances.SELF_ATTENDEE_STATUS + " IS NULL OR " + CalendarContract.Instances.SELF_ATTENDEE_STATUS + " != " + CalendarContract.Attendees.ATTENDEE_STATUS_DECLINED + ")";

    private boolean granted() {
        return getPermissionState("calendar") == PermissionState.GRANTED;
    }

    /** epoch ms from JS, whatever number type the JSON bridge parsed it as */
    private static Long ms(PluginCall call, String key) {
        Object v = call.getData().opt(key);
        return v instanceof Number ? ((Number) v).longValue() : null;
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", granted());
        call.resolve(r);
    }

    @PluginMethod
    public void events(PluginCall call) {
        JSObject r = new JSObject();
        JSArray out = new JSArray();
        r.put("events", out);
        Long from = ms(call, "from"), to = ms(call, "to");
        if (!granted() || from == null || to == null || to <= from) { call.resolve(r); return; }
        if (to - from > MAX_SPAN) to = from + MAX_SPAN;
        Uri.Builder b = CalendarContract.Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(b, from);
        ContentUris.appendId(b, to);
        try (Cursor c = getContext().getContentResolver().query(b.build(), COLS, WHERE, null, CalendarContract.Instances.BEGIN + " ASC")) {
            while (c != null && c.moveToNext() && out.length() < MAX) {
                JSObject e = new JSObject();
                e.put("id", c.getLong(0));
                String title = c.getString(1);
                e.put("title", title == null ? "" : title);
                e.put("start", c.getLong(2));
                e.put("end", c.isNull(3) ? c.getLong(2) : c.getLong(3));
                e.put("allDay", c.getInt(4) != 0);
                if (!c.isNull(5)) e.put("color", String.format("#%06X", 0xFFFFFF & c.getInt(5)));
                out.put(e);
            }
        } catch (SecurityException | IllegalArgumentException ex) {
            // access revoked mid-call or no calendar provider on this device: no events, no error
        }
        call.resolve(r);
    }
}
