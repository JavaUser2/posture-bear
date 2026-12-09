# posture-bear 🐻

A small cartoon bear that pops up above your prompt after every 40 minutes of
active Claude use. It slouches, snaps upright, hops and waves. Then it gives you
one funny posture quip (40 of them, none repeated until all have been shown)
and one 10-second stretch.

- **Got it 🐻** (hotkey `g`): resets the 40-minute timer.
- **Snooze 1h** (hotkey `z`): hides the bear for an hour.
- Idle time doesn't count. A minute counts only if you typed, sent a prompt, or
  Claude was working in the last 5 minutes.
- `/posture-bear` shows the bear now. `/posture-bear status` shows the time left.
  `/posture-bear ok` and `/posture-bear snooze` do what the two buttons do.
- In a cloud session opened from an app, where no screen is attached for mods
  to draw on, the reminder arrives as text in the chat instead (no animation);
  answer it with `/posture-bear ok` or `/posture-bear snooze`.
- No system notifications. It uses only an in-app band and a small in-app toast.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install posture-bear --marketplace JavaUser2/posture-bear
```

Answer `y` to add the marketplace, then press Enter to install for your user.

From a shell:

```
claude plugin install posture-bear --marketplace JavaUser2/posture-bear
```

In the Claude desktop app (Code tab, local session), where `/plugin` does not run:
click **+** next to the prompt box, then **Plugins**, **Add marketplace** with
`JavaUser2/posture-bear`, then **Add plugin**.

The bear shows once right after install as a preview, then every 40 minutes of
active use. In the terminal it appears above the prompt; in the desktop app's Code tab
(local session) it opens in a small pane.

## License

MIT, see [LICENSE](LICENSE).
