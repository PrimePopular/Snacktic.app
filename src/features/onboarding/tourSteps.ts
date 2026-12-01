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
}

export const tourSteps: TourStep[] = [
  { id: 'hello', path: '/', title: "Hi, I'm your Snacktic guide!", text: 'Snacktic is your campus in one app. Let me show you around. It takes less than a minute.', burst: true },
  { id: 'tabs', path: '/', target: 'nav', title: 'Five tabs, everywhere you need', text: 'Home, Discover, Billboards, Games and Rewards. Tap a tab any time to move around.' },
  { id: 'tap-games', path: '/', target: 'tab-games', tap: true, title: 'Your turn', text: 'Go on, tap Games.' },
  { id: 'games', path: '/games', target: 'game-grid', title: 'Play and earn', text: 'Every game earns you Crumb Points. Tap a picture to play, and look out for the Daily Challenge inside each one.' },
  { id: 'tap-rewards', path: '/games', target: 'tab-rewards', tap: true, title: 'Now Rewards', text: 'Tap Rewards to see what your points can buy.' },
  { id: 'rewards', path: '/rewards', target: 'reward-grid', title: 'Points become real things', text: 'Snacks, gifts and digital goods. New members even get special low-price offers.' },
  { id: 'tap-discover', path: '/rewards', target: 'tab-discover', tap: true, title: 'One more', text: 'Tap Discover to see what is happening on campus.' },
  { id: 'discover', path: '/discover', target: 'discover-tabs', title: 'What is on', text: 'Events, places to visit, shops and announcements. Some events even pay you points just for taking a look.' },
  { id: 'events', path: '/discover', title: 'Events you can join', text: 'Take part in Find a Friend and Treasure Hunt: scan QR codes, invite friends and win Crumb Points.' },
  { id: 'extras', path: '/discover', extras: true, title: 'Two quick things', text: 'Tell us what you think in Profile, under Support & Feedback. And keep Snacktic on your home screen so it opens like an app.' },
  { id: 'join', path: '/', last: true, title: 'Ready to start?', text: 'Sign up free and get {bonus} Crumb Points right now. It takes about ten seconds.' },
];
