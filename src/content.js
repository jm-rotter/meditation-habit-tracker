// Guided scripts: [text spoken, base pause in seconds afterwards]. Pauses are scaled to the chosen duration.
import { EXTRA } from './content-more.js'
export { PROGRAMS, JOURNAL_PROMPTS, MOOD_TAGS } from './content-more.js'

export const CATEGORIES = ['All', 'Morning', 'Focus', 'Anxiety', 'Stress', 'Gratitude', 'Kindness', 'Sleep', 'Stories']

const BASE = [
  {
    id: 'basics', title: 'Mindful Breathing', category: 'Focus', durations: [3, 5, 10], hue: [170, 210],
    blurb: 'The foundation: rest your attention on the breath.',
    script: [
      ['Welcome. Find a comfortable position, and let your eyes close, or soften your gaze.', 6],
      ['Take a deep breath in through the nose... and let it go slowly through the mouth.', 8],
      ['Let your breathing return to its natural rhythm. There is nothing to fix or change.', 10],
      ['Notice where you feel the breath most clearly. The nostrils, the chest, or the belly.', 14],
      ['Rest your attention there, and follow each breath in... and each breath out.', 20],
      ['When your mind wanders, and it will, that is completely normal. Simply notice, and gently return to the breath.', 20],
      ['Each time you return, you are strengthening your attention. There is no such thing as doing this wrong.', 20],
      ['Continue breathing, staying with the sensation of each inhale, and each exhale.', 25],
      ['Soon we will finish. Let your awareness widen to include the sounds around you, and the feeling of your body.', 10],
      ['When you are ready, gently open your eyes. Thank yourself for taking this time.', 4],
    ],
  },
  {
    id: 'morning', title: 'Morning Clarity', category: 'Morning', durations: [3, 5, 10], hue: [35, 340],
    blurb: 'Set a calm, intentional tone for the day ahead.',
    script: [
      ['Good morning. Sit tall, and let your shoulders drop away from your ears.', 6],
      ['Take three slow breaths. In through the nose, and out through the mouth.', 18],
      ['Notice how you feel right now. Tired, restless, calm, whatever it is. Simply notice it, without judgement.', 14],
      ['Bring to mind one thing you are looking forward to today, however small.', 16],
      ['Now think about how you want to feel today. Focused? Kind? Unhurried? Choose one word.', 16],
      ['Silently repeat that word with each exhale. Let it settle into your body.', 25],
      ['Imagine moving through your day with that quality. Meeting each moment as it comes.', 20],
      ['Take one more deep breath, and feel the energy gathering in your body.', 8],
      ['When you are ready, open your eyes. Carry this word with you. Have a wonderful day.', 4],
    ],
  },
  {
    id: 'anxiety', title: 'Ground & Settle', category: 'Anxiety', durations: [3, 5, 10], hue: [200, 260],
    blurb: 'A 5-4-3-2-1 grounding practice for racing thoughts.',
    script: [
      ['You are safe in this moment. Let us slow things down together.', 6],
      ['Breathe in for four... and out for six. Longer out-breaths tell your body it can relax.', 20],
      ['Now let us ground. Look around, and name five things you can see. Take your time.', 20],
      ['Notice four things you can feel. The floor beneath you. The fabric on your skin. The air on your face.', 20],
      ['Listen for three sounds. Near, and far away.', 16],
      ['Find two things you can smell, or imagine your favourite scent.', 14],
      ['And one thing you can taste. Or simply notice the inside of your mouth.', 12],
      ['Thoughts and worries are like clouds passing through a wide sky. You are the sky.', 16],
      ['Place a hand on your chest, and feel it rise and fall. You are here, and you are okay.', 20],
      ['Take a final deep breath. When you are ready, return to your day, a little steadier.', 4],
    ],
  },
  {
    id: 'stress', title: 'Release Tension', category: 'Stress', durations: [5, 10], hue: [330, 280],
    blurb: 'Scan the body and let go of held stress.',
    script: [
      ['Settle in, and take a long slow breath. Let it out with a sigh.', 8],
      ['Bring your attention to your forehead, and your jaw. Let them soften. Unclench your teeth.', 14],
      ['Let that softness flow into your neck and shoulders. As you exhale, let them melt downward.', 16],
      ['Feel your arms become heavy, from the shoulders all the way through the fingertips.', 14],
      ['Notice your chest and your belly. With each breath out, release a little more.', 16],
      ['Soften your lower back, your hips, and let your legs be heavy and supported.', 16],
      ['If you find a spot of tension, breathe into it. Imagine the breath carrying the tightness away.', 22],
      ['Scan through the whole body once more, and notice how much more space there is.', 20],
      ['Rest here for a few breaths, deeply relaxed.', 20],
      ['Slowly wiggle your fingers and toes, and gently return. Notice how you feel.', 4],
    ],
  },
  {
    id: 'gratitude', title: 'Gratitude Practice', category: 'Gratitude', durations: [3, 5, 10], hue: [45, 15],
    blurb: 'Notice what is going well, and let it sink in.',
    script: [
      ['Take a comfortable seat, and a few easy breaths.', 8],
      ['Bring to mind someone who has helped you. Picture their face, and feel what they mean to you.', 18],
      ['Silently say, thank you, and let that feeling fill your chest.', 16],
      ['Now think of something simple you enjoyed recently. A warm drink, a good conversation, sunlight.', 18],
      ['Let yourself savour it fully, as if it were happening again.', 20],
      ['Consider something about your body that works for you. Your breath, your heartbeat, your hands.', 18],
      ['Offer a quiet thank you. Gratitude is a muscle, and today you are training it.', 18],
      ['Take a breath, and carry this warmth with you.', 4],
    ],
  },
  {
    id: 'kindness', title: 'Loving-Kindness', category: 'Kindness', durations: [5, 10], hue: [320, 10],
    blurb: 'Cultivate warmth toward yourself and others.',
    script: [
      ['Settle in, and place a hand over your heart if that feels comfortable.', 8],
      ['Silently repeat: May I be safe. May I be healthy. May I be at ease.', 20],
      ['Feel the meaning behind the words, not just the words themselves.', 16],
      ['Now bring to mind someone you love. Picture them clearly.', 14],
      ['May you be safe. May you be healthy. May you be at ease.', 20],
      ['Next, think of a neutral person, perhaps someone you pass but do not know.', 14],
      ['May you be safe. May you be healthy. May you be at ease.', 20],
      ['Finally, extend that wish outward, to everyone, everywhere.', 14],
      ['May all beings be safe. May all beings be happy. May all beings be at peace.', 22],
      ['Rest in this spaciousness. When you are ready, open your eyes.', 4],
    ],
  },
  {
    id: 'sleep', title: 'Body Scan for Sleep', category: 'Sleep', durations: [10, 15, 20], hue: [250, 280],
    blurb: 'Drift off with a slow, soothing scan from head to toe.',
    script: [
      ['Lie down comfortably, and let the bed hold your whole weight.', 8],
      ['Take a deep breath in, and let it go with a long sigh. Again, in, and a slow release.', 14],
      ['There is nothing you need to do now. The day is finished.', 12],
      ['Feel the weight of your head resting. Let your face go soft. Your eyes heavy. Your jaw loose.', 20],
      ['Let your neck and shoulders sink into the mattress.', 18],
      ['Your arms are heavy, and warm. Your hands, completely relaxed.', 18],
      ['Your chest softens. Your belly rises and falls on its own.', 20],
      ['Your hips, your thighs, are sinking deeper with every breath.', 20],
      ['Your knees, your calves, your feet. Heavy, and warm, and still.', 22],
      ['If thoughts arrive, let them drift past like slow clouds. You do not need to follow them.', 24],
      ['With each exhale, you are sinking a little deeper into rest.', 30],
      ['Sleep comes naturally. You can let go now.', 30],
    ],
  },
]

export const MEDITATIONS = [...BASE, ...EXTRA]
export const sessionById = id => MEDITATIONS.find(m => m.id === id)

export const BREATHING = [
  { id: 'calm', title: 'Calm Breath', blurb: 'In 4, out 6. Lowers heart rate.', steps: [['Breathe in', 4], ['Breathe out', 6]], durations: [1, 3, 5, 10], hue: [175, 200] },
  { id: 'box', title: 'Box Breathing', blurb: '4-4-4-4. Used for focus under pressure.', steps: [['Breathe in', 4], ['Hold', 4], ['Breathe out', 4], ['Hold', 4]], durations: [1, 3, 5, 10], hue: [215, 250] },
  { id: '478', title: '4-7-8 Relax', blurb: 'A deep wind-down for sleep and stress.', steps: [['Breathe in', 4], ['Hold', 7], ['Breathe out', 8]], durations: [1, 3, 5], hue: [260, 300] },
  { id: 'coherent', title: 'Coherent 5-5', blurb: 'Balanced rhythm to steady the mind.', steps: [['Breathe in', 5], ['Breathe out', 5]], durations: [1, 3, 5, 10], hue: [150, 190] },
]

export const SILENT = { id: 'silent', title: 'Silent Timer', blurb: 'Meditate in silence with a bell to start and end.', durations: [5, 10, 15, 20, 30, 45], hue: [210, 190] }

export const QUOTES = [
  ['The present moment is the only time over which we have dominion.', 'Thích Nhất Hạnh'],
  ['You can’t stop the waves, but you can learn to surf.', 'Jon Kabat-Zinn'],
  ['Almost everything will work again if you unplug it for a few minutes, including you.', 'Anne Lamott'],
  ['Feelings come and go like clouds in a windy sky. Conscious breathing is my anchor.', 'Thích Nhất Hạnh'],
  ['What we practice, we become.', 'Unknown'],
  ['Within you there is a stillness and a sanctuary to which you can retreat at any time.', 'Hermann Hesse'],
  ['Small steps every day.', 'Unknown'],
  ['The best way to capture moments is to pay attention.', 'Jon Kabat-Zinn'],
  ['Do the hard thing first, but first, breathe.', 'Unknown'],
  ['What is important is seldom urgent, and what is urgent is seldom important.', 'Dwight D. Eisenhower'],
  ['Nature does not hurry, yet everything is accomplished.', 'Lao Tzu'],
  ['Tension is who you think you should be. Relaxation is who you are.', 'Chinese proverb'],
]
export const quoteOfDay = () => QUOTES[Math.floor(Date.now() / 864e5) % QUOTES.length]

export const HABIT_ICONS = ['🧘', '💧', '📖', '🏃', '🥗', '😴', '✍️', '🌿', '🎧', '🙏', '🧠', '☀️']
export const HABIT_COLORS = ['#7ee0c3', '#8ab4ff', '#c4a6ff', '#ff9eb5', '#ffcf7a', '#ff9a76']
export const MOODS = [['😞', 'Low'], ['😕', 'Meh'], ['😐', 'Okay'], ['🙂', 'Good'], ['😄', 'Great']]
