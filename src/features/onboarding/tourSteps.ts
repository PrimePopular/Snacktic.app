/** One stop on the guided tour. The tour moves the person to a real screen, lights up a real part of it, and explains it. */
export interface TourStep {
  id: string;
  /** The screen to be on for this step. */
  path: string;
  /** The part of the screen to light up (matches data-tour="..." in the app). Leave out for a plain message. */
  target?: string;
  /** The person must tap the lit-up part themselves to carry on. */
  tap?: boolean;
  title: string;
  /** Typed out letter by letter. {bonus} becomes the sign-up bonus. */
  text: string;
  /** The final step: Sign up, Google, and "maybe later". */
  last?: boolean;
  /** Shows the "add to home screen" card and the feedback tip. */
  extras?: boolean;
  /** The guide pops out and waves. */
  burst?: boolean;
  /** Which mascot picture to show. */
  pose?: 'hello' | 'yay' | 'yummy' | 'sleepy' | 'hm' | 'letsgo' | 'ouch' | 'whoa';
}

export const tourSteps: TourStep[] = [
  { id: 'hello', pose: 'hello', path: '/', title: "Hey, I'm your Snacktic guide!", text: 'I will show you how to make the most of Snacktic. It takes about a minute, and you pick up Crumb Points as you go.', burst: true },
  { id: 'tabs', pose: 'letsgo', path: '/', target: 'nav', title: 'This is your menu', text: 'Home, Discover, Feed, Games and Rewards. These are the different sections of Snacktic you can explore.' },
  { id: 'tap-games', pose: 'letsgo', path: '/', target: 'tab-games', tap: true, title: 'Your turn!', text: 'Tap the glowing Games tab.' },
  { id: 'games', pose: 'yummy', path: '/games', target: 'game-grid', title: 'Welcome to the games', text: 'Play, win Crumb Points, and come back tomorrow: every game has a Daily Challenge with a fresh try each day.' },
  { id: 'tap-rewards', pose: 'letsgo', path: '/games', target: 'tab-rewards', tap: true, title: 'Nice! Now Rewards', text: 'Tap the glowing Rewards tab to see what your points can buy.' },
  { id: 'rewards', pose: 'whoa', path: '/rewards', target: 'reward-grid', title: 'Points become real things', text: 'This is the Rewards Store. Snacks, gifts and digital goods you can get with Crumb Points. There is plenty more below.' },
  { id: 'tap-discover', pose: 'letsgo', path: '/rewards', target: 'tab-discover', tap: true, title: 'Last tab', text: 'Tap Discover to see what is happening on campus.' },
  { id: 'discover', pose: 'hm', path: '/discover', target: 'discover-tabs', title: 'What is on around you', text: 'Events, places to visit and campus News. After the tour, open an event and read it. Some will even pay you points.' },
  { id: 'news', pose: 'hm', path: '/discover', title: 'Campus News', text: 'The News tab brings the big stories from Nigeria and around the world. For gist closer to home, check the Feed.' },
  { id: 'events', pose: 'letsgo', path: '/discover', title: 'Challenges you can join', text: 'Watch out for challenges like Find a Friend and Treasure Hunt. Scan a QR code, invite a friend, and win Crumb Points.' },
  { id: 'badges', pose: 'sleepy', path: '/discover', title: 'Badges to collect', text: 'You can earn badges on Snacktic, and each one is a little secret. Feeling adventurous? Come back late at night, anytime from 9 to midnight, and see what happens.' },
  { id: 'extras', pose: 'yummy', path: '/discover', extras: true, title: 'Two last things', text: 'Put Snacktic on your home screen so it opens like an app. For more features, saved events, dark mode and more, open your Profile.' },
  { id: 'join', pose: 'yay', path: '/', last: true, title: "That's the tour!", text: 'Sign up free and get {bonus} Crumb Points, plus the ones you just earned.' },
];
