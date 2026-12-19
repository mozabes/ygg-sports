# Contributing

Thanks for your interest in `ygg-sports`!

This is a personal project I build for myself. It scratches my own itches, follows my own opinions, and ships on my own timeline — which is to say, whenever I feel like it.

## Filing Issues

Absolutely feel free to open an issue. I might fix it. I might read it and think "hm, interesting" and then close the tab. I might not see it for six months. There is no SLA. There is no support contract. There is only me, a cup of coffee, and whatever I feel like working on that evening.

That said, a good bug report with a clear reproduction is genuinely appreciated and dramatically increases the odds that something actually happens. Say which league and game, what the site showed, and what it should have said.

## Pull Requests

PRs are welcome in the same way that unsolicited advice is welcome: with cautious optimism and no guarantees.

If you want to fix a bug or add something, go for it. Just know that I may:

- Merge it immediately because it's exactly what I wanted
- Leave it open for an indeterminate amount of time while I think about it
- Close it because it conflicts with a direction I haven't documented anywhere
- Rewrite it completely and then merge it while feeling only slightly guilty

To maximize your chances of success:

1. **Open an issue first** for anything non-trivial. A quick "hey, I want to add X" saves everyone time.
2. **Keep it focused.** One thing per PR. A PR that fixes a bug AND redesigns the standings AND adds a new feature is a PR that sits open forever.
3. **Match the existing style.** TypeScript everywhere, and UI comes from [ygg-ui](https://github.com/mozabes/ygg-ui).
4. **Nothing sport-specific goes in.** Six league apps run on this. If two leagues need different rules, take the rules as options. What only one league needs goes in that league's repo.
5. **Clone it next to ygg-ui.** It's linked as a folder, so `ygg-ui` needs to sit next to this one, built (`yarn build`).
6. **Run the checks,** here and in the league apps your change touches.

   ```bash
   npm run typecheck
   npm test
   ```

## Expectations

None. Genuinely. This is not a community project. There is no roadmap, no milestone, no Discord, no office hours. It's the shared half of some sports sites I made because I wanted them.

If it's useful to you, wonderful. If you improve it and I merge your contribution, even better. If I never respond to your issue — nothing personal, I promise.

Good luck out there.
