# Xprove

One file: `index.html`. Everything the app needs is inside it. It works with no connection, and
whatever a person ticks, logs or builds stays in their own browser on their own phone.

## What it is

A training and nutrition app. A person builds their own plan, or picks the one the first run offers
them from their goal, and the app runs it day by day: today's session with its movements, today's
meals in grams and calories, a tick on what is finished, weight and waist once a week, and a report
of what the weeks add up to. It also has a food library with Egyptian foods and brands, six diet
systems that resolve to the person's own height, weight, age and activity, a split library, a
shopping list, a sleep tracker, a calendar over their own plan, and a search over everything they ate.

## What is not in it

No plan, no history and no numbers of anyone's. It opens with nothing chosen: no plan, no diet
system, no split, and a profile with no height, no weight and no age until the person types them.

## Moving data in or out

History has the backup: one file out, and the same file back in. Importing a backup replaces what is
on the phone with what is in the file, after the app says what the file contains.

## Putting it on a phone

1. Put these files on any static host, over https, in one folder (GitHub Pages works).
2. Open the address in Chrome on the phone.
3. Chrome offers "Add to Home screen"; that installs it as an app with its own icon.
4. After the first open it works with no connection.

## Files

- `index.html` - the whole app, one file, no requests out.
- `manifest.webmanifest` - the name, the colours and the icons the phone installs.
- `sw.js` - caches the app so it opens offline. The cache name carries the build number.
- `icon.png`, `icon-192.png`, `icon-512.png` - the home-screen icons.

## Version

v210p. The build stamp is at the bottom of every page.
