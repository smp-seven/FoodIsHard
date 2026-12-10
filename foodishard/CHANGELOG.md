# Changelog

## 0.1.0
- First skeleton: week planner, recipe view with baby steps, shared shopping list with export, settings, and 8 sample recipes.

## 0.2.0
- Price estimates per recipe, per week and per shop, with in-app price updates shared between users.
- Ingredient swaps (fresh → frozen, fresh ginger → ground, etc.) and a budget mode.
- Emergency meals (about 15 minutes, from the freezer and cupboard).
- All main supermarkets: pick a shop for anything you add, or change it for any item.
- Food rules (allergies, dislikes) and household details now live in settings only.

## 0.3.0
- New "Kitchen table" design. Tonight is the home screen, with Week, Shop and Recipes alongside.
- Meal families: "Another curry"-style swaps, theme nights, and recipes grouped by family.
- Skip a day (eating out, at friends'), plus leftovers nights.
- Cooking mode: one step at a time, timers, screen kept on, baby step highlighted.
- Full nutrition per person (and salt for the baby's portion), from ingredient data.
- In-shop mode: tabs per supermarket, press and hold to select items and move them to another shop (remembered), "Done shopping" summary, and ticks that queue up when there's no signal.
- Food inflation tracking from the ONS food price index (weekly check, can be switched off).
- Add or remove grown-ups, protein goals, and a "Cooking for a baby" switch.

## 0.4.0
- Spice rack & cupboard: mark items Got it / Low / Out; low and out items go on the list, and ticking them off restocks them. A starter-rack button adds the basic spices in one go.
- All 13 recipes rewritten: every ingredient has an amount (spices included), shorter steps for confident cooks, and hands-on time shown.
- "How was it?" after cooking, with a "Cooked it" badge and copyable feedback for recipe fixes.
- tools/check_recipes.py checks every recipe against the house standard.
- Fix: changes made in quick succession could be lost while syncing.

## 0.4.1
- Security: the server now refuses any request that does not come through Home Assistant's Ingress proxy.

## 0.4.2
- Fonts (Fraunces and Inter, SIL Open Font License) are now bundled, so the app makes no requests to Google or anywhere else from your phones.

## 0.4.3
- Every pull-up panel has a close (X) button that stays visible as you scroll.
- The phone's Back button now closes panels and cooking mode instead of leaving the page underneath.
- Panels stand out more in dark mode.

## 0.4.4
- Dinners now shows in the sidebar for non-admin users too (panel_admin: false).

## 0.5.0
- Staples and things you add yourself: you set the price for one, plus an optional size (e.g. "1 carton"). No more automatic matching.
- On the shopping list: a − / + counter for buying several (the cost multiplies) and an × to remove an item. Removing a recipe item or staple moves it to "Not needed this week", where you can bring it back.
- A staple that matches a recipe ingredient (like Milk) now covers it instead of appearing twice.

## 0.5.1
- Budget mode only makes like-for-like swaps (frozen veg, garlic paste, bottled lemon and so on) and never changes the ingredient a dish is named after.
- Swapping an ingredient from a recipe now applies to that recipe only. The week card and Tonight show "with firm tofu" (or similar) so it is obvious.

## 0.6.0
- 45 recipes (up from 13): new curries, pasta and gnocchi, burritos, fajitas and tacos, stir-fries, traybakes, pies, soups and stews, risotto and biryani, bowls, naan pizzas and burgers, and brunch-for-dinner. Most use the air fryer or blender where it saves effort.
- Theme nights reworked: 20 themes in a searchable list (Curry night, Fakeaway night, Brunch for dinner, Italian, Quick night, Air fryer night, Cheap & cheerful, Protein-packed, Try something new, Favourites…). Each shows how many dinners fit. Other days avoid a theme's dinners so the theme still feels special.
- "Eggs" family is now "Brunch for dinner" (old settings carry over). New families: Risotto & rice, Bowls & salads.
- The dinner picker has a search box, and dinners that fit the day's theme come first.
- Recipe checker also checks tags and theme rules.

## 0.6.1
- Baked risotto: less water, so it comes out creamy rather than soupy.
- Black bean burgers: more oats, blitzed first, and a 10-minute chill so they hold together.

## 0.7.0
- New: FoodIsHard can also run online on Cloudflare's free plan for friends without Home Assistant. Each household has its own private data and people sign in with their email (see CLOUDFLARE.md).
- New: Settings → Your data: download a backup of everything, or restore one. Backups move between the Home Assistant and online versions.
- The app's data changes now live in one shared file (ops.js) used by both versions.

## 0.8.0
- Online version: households and invites now live in a small database instead of a settings file. Admins invite new households from Settings → Admin; anyone can invite their partner from Settings → Who's in your household. With an optional Cloudflare API token, invites and removals update the sign-in list automatically.
- Online version: rename yourself and your household; admins can delete a household (and its data).
- Home Assistant version: no changes beyond the version number.

## 0.8.1
- Settings → About: what is stored and who can see it (worded for whichever version you run), plus food-safety notes on allergies, vegetarian labels and babies.

## 0.8.2
- Both versions: old shopping lists are deleted after 8 weeks and meal plans after a year, so data stays small and tidy.
- Online version: data is kept in Cloudflare's EU data centres (DATA_REGION, default "eu").

## 0.8.3
- Online version: invite messages mention signing in with Google or an email code. Set-up guide covers adding Google sign-in.

## 0.8.4
- All rights reserved licence. About page links to the privacy policy and terms on foodishard.uk.

## 0.9.0
- Online version: an admin dashboard. Admin emails that aren't in a household open straight to it. It lists everyone by household with join date, last active and who invited them, with search and filters for "never signed in" and "inactive". From it you can create households, add, move and remove people, rename or delete households, re-copy invite messages and re-sync sign-in. Last active is recorded at most once an hour, and the privacy policy says so.
- The FoodIsHard logo is in the app, on the home screen icon and in the browser tab. Adding the app to your home screen opens it full-screen.
- The first tab is now "Today", and Settings (a clearer cog) is at the top of every main screen. Back returns you to where you were.
- New households start with no staples (the test porridge, milk and yoghurt are gone).

## 0.9.1
- Cleaner settings cog.

## 0.9.2
- Baby mode: gentle suggestions as the baby grows, based on their corrected age if a due date is set. It suggests moving on to finger foods (from about 7 months) and chopped family food (from about 10 to 12 months), and a rough baby portion size for their age. Nothing changes until you tap "Yes, change it", and "Not yet" hides a suggestion. Under 6 months it reminds you that most babies start solids around then. A card on Today shows when there's something to review.

## 0.9.3
- "Cooking for little ones": add as many babies and young children as you like, each with their own name, birth date (and due date if early), eating stage and portion. Each child has a colour. Recipes and cooking mode show a coloured note for each child at their own stage, the "take their portions out" step names them all, and each child gets their own salt check for their age. Growing-up suggestions work per child.
- New eating stage, "Family food", for toddlers and older (suggested from about 2 years).
- Existing baby settings carry over automatically as the first child.

## 0.9.4
- Online version: the app opens without signal. The phone keeps a copy of the app, your latest plan and shopping list. Ticks and changes are saved on the phone and sent when you're back online.
- Online version: when your sign-in expires, a banner says so with a "Sign in again" button, instead of "no signal". Changes made meanwhile are kept and sent after you sign in.
- Shopping notes that mention the baby now use your children's names, and are hidden for households without little ones.
- The no-signal badge on the shopping list sits under the heading.
- Home Assistant: no offline copy (by design). Otherwise the same.

## 0.9.5
- Online version: admins get a **Recipe feedback** screen, off the admin dashboard. It shows every household's ratings and notes, newest first or grouped by recipe, with filters, search and a "new" count, plus a button that copies them for Claude without anyone's names.
- The rating sheet and About now say that ratings and notes are visible to whoever runs FoodIsHard. The Home Assistant version is unchanged.
- Online version: the "Copy your feedback" setting is gone, since the admin sees everyone's feedback. Home Assistant keeps it.

## 0.9.6
- Online version: **Sign out** in Settings → Your account and on the admin dashboard. It clears this device's copy, so the next person can't see it offline, then ends the sign-in.
- Online version: **Delete my account** in Settings → Your account. It removes you and your email from the sign-in list, and takes your name off the household's past ticks and notes. If you're the last person in the household, it deletes the household and all its data too, with an offer to download a backup first.
- About and the privacy policy explain both. Home Assistant is unchanged.
- Setting a spice to Got it, Low or Out, or tapping Favourite or Never again on a recipe, no longer jumps back to the top of the panel. (Both versions.)

## 0.9.7
- Every recipe's method has been rewritten for people who don't cook much. Each starts with a **Get ready** step for the chopping, draining and slicing, and each cooking step says which pan, what heat, how long and what "done" looks like. Nothing is used before it has been prepared, for example the halved tomatoes in the halloumi couscous. Long steps are split up.
- Cooking mode offers a timer for a step's longest wait ("stir for 1 minute, then simmer for 20" offers 20 minutes, not 1).

## 0.9.8
- Calories replace protein on the Today card, the week list, the recipe list and the recipe panel. Tap a person's figure for the full nutrition, which still includes protein and the protein goal. The week list shows one figure when everyone's portion is the same.

## 0.9.9
- Online version: admins can **Message everyone** from the admin dashboard. The message appears as a card at the top of the app the next time each person opens it, until they tap **Got it**. Each person sees it once, whichever phone they use. The dashboard shows how many people have seen it, and you can take it down or replace it.

## 0.10.0
- **Shopping through the week:** pressing **Done shopping** moves everything ticked into **Bought this week**, stamped with the day, time and who shopped. The list then shows only what's left, and its total is what's still to buy, with anything already in the trolley shown separately. Bought this week, at the bottom of the list, shows each trip with its total, the week's total so far, and **Put back** for anything filed by mistake. Untick all leaves bought items alone. The Today card shows what's left to buy.
- **After cooking:** once today's dinner has been cooked to the last step, the Today card offers **Leave feedback** and **Again** instead of Start cooking. After rating, it shows "Cooked · you loved it".

## 0.10.1
- Online version: updates arrive faster. The app checks for a new version whenever you switch back to it, and reloads itself once the new version has downloaded. It waits if you're cooking or have a panel open. Previously the first open after an update showed the old version.

## 0.10.2
- Online version: **updates wait for you.** When a new version has downloaded, a blue **!** appears on the Settings button, and Settings shows **Update ready** with what's new and an **Update now** button. Otherwise it updates the next time the app is fully closed and reopened.
- Each version's files are now kept together. Before, files were refreshed one at a time, so a phone could briefly run a mix of old and new code. That caused, for example, Done shopping to clear the list and then put it all back.
- If the server ever refuses a change, the app now says so instead of quietly undoing it.
- New file `whatsnew.json`: the short notes shown in the Update ready card.

## 0.10.3
- **Recipe and baby-safety review:**
  - Five recipes hid a step everyone needs inside the baby step: saag paneer, lemon ricotta pasta, veg chow mein, the cheesy bean pasta bake and the frittata. Those steps now show for every household, and the recipe checker refuses a baby step that holds anything else.
  - Baby notes say **full-fat** plain yoghurt, since under-2s need full-fat dairy. With little ones, the shopping list suggests a small pot.
  - Little ones get soft chickpeas held back from the tin, not crispy roasted ones. Beansprouts are always cooked until piping hot, and only after the baby's portion comes out. Edamame and peas are squashed. Eggs for little ones are always fully set.
  - Fixed baby notes that didn't match their steps (traybake, tacos, enchiladas). Huevos rancheros now cooks the baby's egg in its own pan, and the baby's ricotta in the lemon ricotta pasta is taken before the raw garlic goes in.
  - The recipe panel warns when shop-bought foods (bread, wraps, gnocchi, beans and so on) put a child's portion over half their daily salt limit, and when a child is under 6 months.
  - Feta is marked as salty. Allergen prompts were added for sulphites (bottled lemon and lime juice, dried apricots), milk (chapatis), gluten (falafel), and sesame, milk and egg (burger buns).
  - Bread and coriander amounts use consistent units, and the jacket potato gives times for more than one.
- **New in recipes:** text in `[[double brackets]]` inside a step only shows to households with little ones, e.g. "keep a spoonful back for the baby".
- **Security:** tighter checks on every change sent to the server, in both versions. The online version only accepts changes from the app's own pages, adds standard browser protection headers, and requires the sign-in token's issuer. CLOUDFLARE.md now recommends the Lax cookie setting for the sign-in.

## 0.10.4
- **Allergy question on first use:** a household with no allergies set is asked once, on the Today screen. Households that have already set theirs never see it.
- **Allergen-aware budget swaps:** budget mode never automatically swaps in an ingredient carrying something the household avoids, e.g. bottled lemon juice when avoiding sulphites.
- **Recipe checker:** fails if any ingredient's name or note mentions coconut without being tagged with it, so a new product can't slip past the coconut setting.
- **Recipe fixes:** the paneer curry takes the baby's portion before the (0% fat) yoghurt goes in. Cheesy beans on toast says to fry the baby's egg until the yolk is firm. The traybake's chopped-stage note no longer suggests halloumi.
- **Security:** both versions refuse keys named after JavaScript's built-in object properties, and cap the length of shopping items and feedback tags. The online version adds a full content security policy, so only the app's own files can run, including on error pages and recipe data.
- Local test server: passes the Worker's headers through, so it behaves like the real thing.

## 0.10.5
- **Amounts in cooking mode:** each step lists the ingredients it names, with amounts for your household. The most specific name wins, e.g. "black pepper" isn't confused with red peppers, and "the beans" lists both kinds when a recipe uses two.
- **Start-by time:** set a usual dinner time in Settings (Week & planning). The Today card then says "Start by 17:25", or suggests Quicker if it's already too late.
- **Undo after Shuffle:** the toast after reshuffling the week has an Undo button for 6 seconds.
- **Longer memory:** the planner tries to avoid anything from the last 3 weeks (at least the last 1). Meals you rated "loved it" come up twice as often, and "not again" hardly ever.

## 0.10.6
- **Who's eating:** ⋯ on any day → "Who's eating / cook double…" adds guests or takes someone off for that night, in adult portions. The shopping list, the day's cost, and the recipe and cooking mode on the night all use the adjusted amounts.
- **Cook double:** doubles that night's amounts and makes the next day "Leftovers from Tuesday's …". Turning it off puts the next day's dinner back.
- **Left over on the list:** things that go off within days (fresh veg, soft cheeses, tofu, opened tins and so on) show what's left of the pack, e.g. "¾ tin left over". Long-keeping things don't, to keep the list readable.
- **Aisle order:** Settings → Shopping & prices → Aisle order lets a household match the list to their shop.
- **Leftovers guidance:** every recipe ends with how to cool, store, freeze and reheat it, following Food Standards Agency and NHS advice. Rice and couscous dishes get the stricter 1-hour/24-hour rule, rice on the side gets its own line, and 14 recipes say what freezes well. Leftovers night on the Today card reminds you to reheat once, until steaming hot.
- **Fixes:** closing the Swap panel (X, tapping outside or Back) returns to the recipe or shopping item it came from. The "under 6 months" note now uses the baby's actual age, as NHS advice does, so a mistyped due date can't trigger it.

## 0.10.7
- **Uses up part-packs:** when planning, each candidate dinner is scored by how it changes the week's leftovers of things that go off. Using up half a cauliflower scores well; opening a new tub for 50 g scores badly. In 300 simulated weeks, the packs-worth left over fell from about 5.1 to 3.6 a week, still within the usual variety, theme and time rules.
- **Use up the rest:** tapping a shopping item that shows "left over" suggests up to four recipes not already planned that use it. Choosing one asks which day to put it on.
- **Nudges instead of a tutorial:** the first-use allergy card on Today is gone. When something important isn't set (allergies not confirmed, a child without a birth date), the Settings button glows and so does the field, until it's done. Allergies can be confirmed with "No allergies in our household". The glow is still for anyone who prefers reduced motion.

## 0.10.8
- **Weekly staples** have their own panel, opened from the shopping list's ⋯ menu ("Weekly staples…") or from Settings. Adding a staple puts the cursor straight in its name.
- **Undo shuffle** is now a button next to "Shuffle again", replacing the toast's short-lived Undo. It stays until you change something else in that week, since undoing then would lose that change.

## 0.10.9
Fixes from a review of the new features:
- **Pack rounding:** up to 15% over the packs you're buying no longer buys another (e.g. 1⅛ tins for two adults and a baby is 1 tin, 2¼ is 2). Applies to the list, prices and left-over notes.
- **Cook double** leaves a night off or a locked day as it is (the extra keeps for lunch). Turning it off restores the next day exactly as it was, including an empty day.
- **A day's amounts everywhere:** opening a recipe from the week or the Today list shows that day's guests or cook-double amounts ("for 4¼ portions (Sunday: +2 guests)"), and its Cook button uses them.
- **Undo shuffle** disappears when anyone changes the week, including a partner on another phone.
- **Cooking mode:** "half the oil" and "the rest of the oil" show half the amount. A short name no longer pulls in a similar ingredient ("onion" no longer lists the spring onions).
- **Use up the rest:** suggestions are ranked by what they'd do to the week's part-packs, and ones that would open more than they use are dropped. Putting one on a leftovers night switches off cook double on the day the leftovers came from.
- **Start-by wording:** when it's later than planned: "Dinner around 18:50 if you start now". It no longer shows after midnight.
- **Tidy-ups:** dishes with rice or couscous mixed through are marked `grainsMixed` in recipes.json, checked by the recipe checker. The old allergy card code is removed.

## 0.11.0
- **Who you cook for:** Settings has one list of everyone who eats dinner, grown-ups and little ones together, with the total ("2½ portions a night") at the top. Tapping a grown-up opens their panel:
  - named sizes (Smaller, Regular, Larger, Extra), with Fine-tune for anything in between;
  - what the size means ("about 860 kcal for a typical dinner; 90 g of pasta becomes 115 g");
  - the protein goal, now optional and tucked in here.
  Tapping a little one opens their details and growing-up suggestions. In the online version, adding a grown-up offers your household members' names. The separate on/off switch for little ones has gone: adding one switches them on, and removing the last switches them off.
- **Who's eating, by name:** each night's panel lists everyone with a switch, plus guests and cook double. Every dinner in the week shows a chip, e.g. "Everyone eating" or "Alex out · +2 guests", which opens it. Nights saved with the older +/- adjustment still work.
- **Calmer leftovers:** one "Left over this week" card at the bottom of the shopping list replaces the amber note on each line. "Ideas" appears only where a recipe would use the rest without opening more. The storing and reheating guidance in each recipe starts folded.

## 0.11.1
- **"Cooking for little ones" switch is back**, in Who you cook for, between the grown-ups and the little ones. Off leaves their portions and notes out but keeps their details ("Bo is saved but left out for now"). Switching on with nobody added opens a new little one's details.
- **Tidier rows** in Who you cook for and Who's eating: each name sits on its own line with the details underneath, so names line up whatever their length. A little one's colour is a stripe down the left instead of a dot, and their details are shorter ("9 months · Finger foods · ¼ portion").

## 0.11.2
- **Weekly staples** have a card on the shopping list, next to the spice rack, showing what's on it ("Milk, Bread, Oats + 1 more"). The Settings row shows the same.
- **Shopping list buttons:** "+ Add item" and "Done shopping" are side by side and the same size. The page leaves room at the bottom, so the buttons no longer cover the last lines.

## 0.11.3
- **Less small print:** a copy pass on the grey helper text, panel intros, empty states and toasts. Explanations of how a feature works, lines that repeated the heading, and anything obvious are cut or shortened (about 70 edits). Safety wording is unchanged: allergies, baby and salt notes, storing and reheating, the vegetarian rule, About, and the delete and restore warnings. A few small layout touches keep spacing where a line was removed. Kept on purpose: "Tap an item to fix its price or swap it; hold to select several", "≈ £x left" on the Today card, "Everyone who eats dinner, signed in or not", and the note that people who join later see an admin message too.

## 0.11.4
- Weekly staples are now only on the shopping list (the card, and the ⋯ menu), no longer in Settings.

## 0.11.5
- The weekly staples card also shows on an empty shopping list, so a new household can add staples before planning (needed now they are not in Settings).

## 0.11.6
- Shopping list: counted items (eggs, wraps, buns) are no longer rounded down, and the "a little over doesn't buy another pack" allowance is capped at under a third of a pack.

## 0.11.7
- Settings: removed the "Receipt reader: coming later" placeholder row.

## 0.11.8
- Week: the who's-eating button shows only the people icon unless the day is adjusted.

## 0.11.9
- Week: the who's-eating button sits next to the lock; the adjusted-day pill only shows when something has changed.

## 0.11.10
- Cooking mode: "the rest of" only shows half when an earlier step used half; otherwise it shows the amount marked "(the rest)".

## 0.11.11
- Grown-ups added before 0.11 get a permanent id on first load, so who's-out nights can't move to someone else when a person is removed.

## 0.11.12
- Fixed spice rack and cupboard items marked Low or Out not appearing on the shopping list.
- Spice rack: the starter-rack button is replaced by "Add N unchecked for this week".

## 0.11.13
- Done shopping sets ticked spice rack and cupboard items back to "Got it".

## 0.11.14
- Online: Settings → Report a problem. Reports arrive in the admin Feedback screen with the app version, device type and last error.

## 0.11.15
- Online beta: a small 💬 button on every page opens Report a problem (switch: REPORT_BUBBLE in ui.js).

## 0.11.16
- Online: the 💬 report button is now switched on or off for everyone from the admin panel, with no release needed.

## 0.11.17
- Admin: problem reports have their own screen and "new" count, separate from recipe feedback.

## 0.11.18
- Admin: Problem reports has a "Copy for Claude" button (newest first, no names).

## 0.11.19 – 0.11.20
- Settings: gentler wording for the always-vegetarian rule.

## 0.11.21
- New app icon and logo: the steaming bowl, now with a sweat drop.

## 0.11.22
- Recipe ratings are anonymous in the admin Feedback screen and its copy. Problem reports keep the name so the admin can follow up. Privacy wording updated.

## 0.11.23
- Online, in a browser tab: Back from the first screen stays in the app with a hint; a second Back leaves. Stops people landing on the expired sign-in page and thinking they were signed out.

## 0.11.24
- Who you cook for: up to 10 grown-ups and 10 little ones per household, checked in the app, the online server and Home Assistant.

## 0.11.25
- Admin: problem reports can be deleted (bin button on each report).

## 0.11.26
- A few small surprises.

## 0.11.27
- Shopping: switch between this week and up to 12 weeks ahead. Ticking, Done shopping, extras and moving items all apply to the week being shown. Shortcut to next week's list when it has dinners planned.

## 0.11.28
- Admin: a simpler, step-by-step invite message.

## 0.11.29
- Admin: invite message sign-in step shortened.

## 0.11.30
- Shopping opens on next week's list on the last day of the week (if next week has dinners) or once this week's is all bought. The Tonight card and the tab badge follow the same week.

## 0.11.31
- Admin: "See it as a new household" shows a blank household on screen only (nothing sent, saved or synced) with a banner to go back.

## 0.11.32
- Shops you use: ticks on selected shops, faded dashed chips for ones turned off, and a "N of M selected" line.

## 0.11.33
- Settings: "Weeknight/Weekend cooking time", with options shown as "Up to N minutes".

## 0.11.34
- Week: the shuffle button says "Shuffle the rest" when days are locked, otherwise "Shuffle the week".

## 0.11.35
- Tonight: the shopping card says "Shopping list" when nothing is left to buy.

## 0.11.36
- New households: a "Start here" bubble under the glowing Settings button until Settings is first opened (per device; not used up by the admin preview).

## 0.11.37
- "Start here" bubble now sits to the left of the Settings button.

## 0.11.38
- Week: one-time tip pointing at the lock the first time a dinner is picked, swapped or changed for a day (skipped if the lock has been used). Stays at least 3 seconds; any touch after that dismisses it.

## 0.11.39
- Week: "Choose a dinner" on empty days is a full-width dashed button. "Start here" bubble only shows on Tonight, so it never covers other header buttons.

## 0.11.40
- Week: Another, Swap and Skip do nothing on a locked day; they look faded and tapping one shakes and glows the lock.

## 0.11.41
- About and privacy policy: clearer wording on where data is kept and the host's access (not shown in the app; only accessed if asked). Rating form note updated for anonymous ratings.

## 0.11.42
- About and privacy policy: "latest announcement" instead of "latest message from the host".

## 0.11.43
- Little ones: stored as an optional first name or nickname, month and year of birth, and weeks early. Exact birth and due dates are no longer kept; existing data is converted once on load. Ages count from the end of the birth month so they are never overstated. About and privacy policy updated.

## 0.11.44
- Online: a one-time "Before you start" screen asks people to agree to the terms of use (version and time recorded; shown again if the terms version changes). Privacy policy linked as information.
- Allergies: consent wording on the allergy question. Admin shows who has agreed to the terms. Terms and privacy policy updated.

## 0.11.45
- Terms of use: only new joiners are asked during the beta. Admin can ask everyone to agree to updated terms, with a list of what's changed shown on the agreement screen. Who needs to agree is decided by the server, so no app release is needed when the terms change.

## 0.11.46
- Terms: the server enforces agreement for data changes and restores; offline reloads still show the screen; the app behind it is unreachable; agreeing on one phone clears the screen on others; every agreement is kept as a record; members no longer receive each other's agreement dates.
- Allergies: consent asked before the first is stored, and once for households that already had allergies ticked; recorded with the household.
- Ratings: admin sees the day only, and the rating log no longer notes the household.
- Little ones: exact birth dates are trimmed by the server too (ops, loading, restores; Home Assistant mirrored).

## 0.11.47
- Privacy policy rewritten: legal basis for each use, who can see what, retention for everything, rights, complaints (including the ICO), 18+. Terms: age, how changes are notified, contact route, negligence wording. About updated to match. Agreement records are deleted with the person.

## 0.11.48
- Admin preview as a new household now shows the terms agreement screen and the allergy confirmation (nothing is recorded).

## 0.11.49
- Life is hard: an optional fifth tab for household routines (Settings → Around the house, off by default). Each routine shows when it was last done and by whom, with one tap to mark it done (and Undo). Optional timing: any time, every day, morning and evening, or certain weekdays. Starter ideas plus your own, with an emoji. Calm sea colours. No overdue warnings, points, reminders or assigning.
- Syncs through the household in both versions (new `chore_*` changes in ops.js, mirrored in server.py). Each routine keeps only its last 6 ticks. Backups include routines. About and the privacy policy mention them.

## 0.11.50
- Life is hard: lighter sea blue (buttons use a pale teal with dark text). Adding an idea from the empty screen keeps the other ideas on screen, with Undo and a Done button, until you leave the tab.

## 0.11.51
- Life is hard: tapping a routine within 30 minutes of its last tick asks "done again" or "take that back", so a double tap can't count twice and a mistake can be undone after the Undo has gone. A routine's edit panel lists its recent ticks, each with Remove.

## 0.11.52
- Life is hard: tapping a routine that is done for now unticks it (with Undo), replacing the "done again / take back" panel that could add a second tick. Routines can be removed from the list (bin button) or their edit panel, with a confirmation.

## 0.11.53
- Life is hard: the "Add or change" button is now "Add, change or remove".

## 0.11.54
- Life is hard: one way to add a routine. The first visit explains the utility with a single "Add a routine" button; the add panel shows ideas that fill in the form (nothing is added until you tap Add). Ideas removed from the page and the Routines list.

## 0.11.55
- Life is hard: morning-and-evening routines have separate Morning and Evening buttons, each ticked and unticked on its own at any time of day. Ticks remember which half they were for (older ticks still go by the time they were made). Home Assistant mirrored.

## 0.11.56
- Life is hard: new "Several times a day" timing (2 to 6). The card shows "N of M today" and one button per time, each ticked and unticked on its own. Limits checked in the app, online and Home Assistant. Ticks kept per routine raised from 6 to 8.

## 0.11.57
- Shopping: the leftovers card now lists spare amounts from items that have been bought (ticked or Done shopping), not items still to buy. Renamed "Left over after this week's dinners", with a one-line explanation.

## 0.11.58
- Use-up ideas: ranked by how far the spare amount goes (whole meal for the household first, then portions), labelled in plain words; recipes that would need more of the ingredient are no longer suggested.

## 0.11.59
- A separate test version (staging): its own Worker and data, its own sign-in rule, deployed from the staging branch, with an orange "Test version" bar. Setup steps in CLOUDFLARE.md.

## 0.11.61
- Cooking mode: "most of the" shows about three-quarters of the amount, and a later "the rest/last/remaining" shows the remaining quarter (half after "half the"). Fixes the full amount showing twice (e.g. the cheese in the gnocchi).

## 0.12.0
- Quick leftover lunches (grown-ups): lunch templates filled from the week's real leftovers; pick a day and 1 or 2 people; cheap basics (wraps, pittas, bread) suggested, never required; a lunch line under the day's dinner and on Tonight.
- Leftovers: amount shown first; lunches or a dinner swap first depending on how much is left; a simple leftover screen without price or shop.
- Keeping leftovers safely: every perishable has a "keeps N days once opened" figure (reviewed against FSA guidance and UK packets, and required by the recipe checker), with use-by notes, keeping tips and freezing advice. Lunches are only offered on safe days.
- Fixes: cooking mode amounts for "most of" and "the last of".
- A separate test version (staging) for trying changes first.
- Versioning: from 0.12.0, new features bump the middle number and fixes the last. Some 0.11.x releases (Life is hard, the terms agreement) were new features released as patches.

## 0.13.0 – 0.13.1
- Week: press and hold a day (or ⋯ → "Swap with another day…") and it lifts and wiggles; tap another day and the two dinners slide into each other's places. Swaps two dinners (recipe, leftovers, notes, lock, cook double), with Undo. Who's eating, guests and lunches stay with their date. Refused if a leftovers night would end up before the dinner it comes from.

## 0.13.2 – 0.13.6
- Week: the Swap and "Another…" buttons ask "Swap this dinner?" in a small speech bubble by the button before changing a day's dinner. Swapping two days stays instant (with Undo).
- "Are you sure?" questions everywhere use an app-styled card instead of the browser's own popup (red button for deletes).
- Updates: an update found as the app opens (or after an hour or more away), before anything's tapped, applies straight away with a short "updated" note. The Update ready card is kept for updates that arrive mid-use.

## 0.13.7 – 0.13.13
- A few small tweaks.
- The 💬 Report a problem button is smaller and fainter until tapped.

## 0.13.14
- Updates: if a newer version is live but hasn't reached the phone after a minute, Update ready appears anyway and Update now clears the saved copy and reloads (plan, list and settings are on the server; nothing on the phone is lost).
- An emergency switch for urgent fixes: phones older than `minVersion` in whatsnew.json clear their saved copy and reload when opened.

## 0.14.0 – 0.14.14
- Settings: "Who's in your household" and "Who you cook for" are now one section headed by the household's name (tap to rename). Everyone with the app is one of the grown-ups. Their panel shows "Account email" as stars until you tap the eye (for showing the app to someone) has "Invite to the app" or "Remove from the app". "Add a grown-up" can invite them at the same time.
- A new household's first account takes over "Adult 1" with their name; inviting into "Adult 2" gives it the invited name. Existing accounts are matched by name; any that can't be are asked about once ("Who is this?").
- Removing a grown-up who has the app also removes their access (after asking). You can't remove yourself there (Delete my account does that).
- Renaming the grown-up who is you also updates the name on your ticks and notes.
- The portions total sits at the bottom of the household list; tap it for a breakdown in a small bubble. The admin dashboard link (admins only) is at the top of Settings.
- Dislikes: a searchable list of every ingredient, each showing how many dinners use it; ticked ones are never suggested. Previously typed dislikes are converted where they clearly match an ingredient (plurals and partial names forgiven); any that don't stay avoided and can be removed.
- Theme nights: an on/off switch; the seven days only show when it's on. Switching off ignores the themes but keeps the picks for switching back on. Households that had set any themes start switched on.
- Dinner time, cooking times and the week's start day have their own "Schedule" section.
- Backups, sign out and delete account are together in one panel ("Your account and data" → Manage, at the bottom of Settings).
- Budget mode: with it on, a "Using X of Y swaps · Select" row, boxed together with the switch, opens the list of like-for-like swaps; untick any to keep that ingredient fresh. This week's saving is shown there.
- Panels stay above the on-screen keyboard on browsers that don't resize for it, and tapping a panel's search box lifts it to the top so results show.

## 0.15.0 – 0.15.2
- Shopping list: items that keep once opened (frozen, dry goods, jars; never tins, fresh or chilled) show "Bought N weeks ago. Still got some?" with a Got it button when you ticked them as bought in the last 6 weeks and that pack was clearly more than those dinners used (at least 30% left). It's only a hint: nothing is assumed or taken off the list.
- Shopping list: the whole left strip of each row (full height) ticks the item, so a slightly missed tap no longer opens it. The Got it button on the hint has a green border.
- Folding sections ("Not needed this week" and others) show an arrow that turns when opened.

## 0.16.0 – 0.16.1
- Week: empty days have a "Choose for me" button (picks one dinner for that day, respecting its theme).
- Shuffle part-way through the current week: days already gone are left alone; empty ones are marked skipped.
- Aisle order: drag the ≡ handle to reorder (arrow keys work too), instead of up/down buttons.
- Update now uses the newest downloaded version (the one the card found may have been replaced by a later one), and if the switch hasn't happened within 3 seconds it clears the saved copy and loads fresh instead of reloading the old version.

## 0.17.0 – 0.17.2
- Allergy versions of recipes. A recipe's ingredient can say what to do when the household avoids an allergen it contains (`alt`): leave it out, or swap it. Started with milk: 21 recipes adapt (toppings left off; oat drink for milk, a coconut-based dairy-free yoghurt for yoghurt in sauces, marinades, raita and slaw, oil for butter, flatbreads for naan, firm tofu for paneer). Recipes named after their dairy (halloumi, feta, ricotta, mozzarella, "cheesy", "creamy") stay out. With milk avoided, 27 of 45 dinners are available, up from 6.
- Swaps are checked against all the household's allergies like any other ingredient. Adapted recipes show "Adapted for your allergies" with each change, on the recipe, in the recipe list and in cooking mode, with a reminder to check labels.
- New ingredients: oat drink, dairy-free yoghurt alternative. The recipe checker validates allergy tags (real allergen, the ingredient contains it, and the swap doesn't).
- After an independent review: with milk avoided, adapted recipes use their own dairy-free name, blurb, steps and little-ones' notes everywhere, including cooking mode (e.g. "Tofu & pea curry", with "drain and press the tofu"). The baby notes no longer suggest yoghurt, cheese or ricotta.
- The recipe checker refuses any dairy-free recipe where a rewrite doesn't match, a dairy word is left in its name, blurb, steps or baby notes, or a dairy ingredient has no swap.
- Swaps can list options in order of preference, with the first that clears all the household's allergies used. Yoghurt alternatives are plain and unsweetened: soya, then oat, then coconut. Milk with coconut keeps these recipes; milk with soya uses oat.
- Ten more recipes adapt: shakshuka, frittata and roasted pepper pasta without the feta; beans on toast with an egg; falafel wraps; jacket potato with beans; tomato soup with toast; and tofu in the halloumi fajitas, traybake and couscous. With milk avoided, 37 of 45 dinners are available.
- Cottage pie mash uses oil and the potato cooking water (oat drink removed). The risotto gets its own finish. Enchiladas are covered with foil. Chapatis are no longer "(or naan)". Stock cubes, sliced and crusty bread, flatbreads and wraps say to check the label for milk. The note explains that UK labels show milk in bold, and adds a doctor's or dietitian's advice line for little ones.
- Second review: the soup's little-ones' notes say toast, not "toastie" (which reads as cheese). Little-ones' notes say "a little water, or their usual breast milk or formula" instead of "their usual milk". Tofu is pressed during "Get ready" (traybake, fajitas), and on the traybake it's tossed in oil and paprika. The frittata and falafel wraps lose a step that no longer did anything. Aloo gobi says to serve with the chapatis. Tofu dishes' times include pressing. Rice pouches say to check the label for milk.
- The checker also refuses "toastie" and "their usual milk" in dairy-free text.
- For everyone: huevos rancheros "make a hollow" for each egg; the biryani's eggs are described as boiled.

## 0.18.0 – 0.18.1
- Settings → Food: a Vegan switch. It filters and adapts recipes as milk and egg allergies would (29 of 45 dinners today), without ticking those allergies. Changes made only because of it are worded "Made vegan" instead of "Adapted for your allergies", with a lighter label reminder and, with little ones, a pointer to the health visitor about vitamins and nutrients. A real milk allergy still uses the allergy wording.
- The vegan little-ones tip (ask your health visitor about vitamins and nutrients) is a tile under the Vegan switch, boxed with it, shown only with little ones, and no longer repeated on every recipe.

## 0.19.0 – 0.19.1
- Settings → Schedule: "Shop twice a week" (off by default), with a choice of second shop day. The Shop page splits into "First shop" (dinners up to the second shop, plus anything that keeps) and "<Day> shop" (fresh things for the rest of the week), each with what's left to get and its cost. Only fresh, perishable ingredients are split by day; tins, dry, frozen and cupboard things are bought in the first shop. Each trip's items have their own ticks.
- The second-shop day picker lists days in the week's own order and shows what each shop covers. If the week start is changed to the second shop's day, the second shop moves to halfway through the week instead of the split quietly switching off. Shop page headings handle a trip covering a single day.

## 0.22.0
- Life is hard: Routines | Calendar. A shared household calendar: an agenda (Today, Tomorrow, then each day with events), coloured event cards with times or "All day", who's going and a note, repeats (weekly, fortnightly, monthly, yearly, with an optional end), and that day's dinner shown quietly, linking to the Week. Pull down, or tap the month, for a month grid to jump to any day.
- Each person picks a colour. Two people's colours blend by hue at a fixed lightness (OKLCH), so they mix cleanly instead of going muddy; mixes in the olive zone become a clear gold; colours too far apart, and three or more people, show as stripes.
- End-to-end encrypted. Each event is locked on the phone (AES-GCM, 256-bit) before it's sent; the server stores only { iv, ct } and refuses anything readable. The key stays on the household's phones: the setup screen asks people to confirm FoodIsHard can't recover it, shows a calendar code to save (e.g. in Bitwarden), and other phones join by QR code, link or typing the code. "Start a new calendar" deletes everything for a household that's lost its code.
- A small QR code generator (qr.js, after Project Nayuki's reference), checked by tools/check_qr.py, which scans its output with OpenCV.
- The privacy policy explains the calendar's encryption, what the host can and can't see, and that a lost calendar can't be recovered.
- Fix: search boxes in panels (Dislikes, budget Swaps) now lift above the keyboard when tapped. The previous version used an inline handler, which the app's security policy blocks.

## 0.22.1
- Life is hard: the page title ("Around the house" / "Your household's calendar") is gone; the Routines | Calendar switch sits in its place under the day, so more fits below the waves.
- Calendar: an "Empty days" switch beside the month. On (the default), every day is listed, with "Nothing planned" on free days; off, only days with something planned (plus a day picked from the month grid). It's stored per phone.
- Fix: the admin-only page could fail to load for an admin with no household.

## 0.22.2
- Calendar: shopping days from Settings → Schedule. The first shop is on the day the week starts ("Shopping day", or "First shop" when shopping twice a week) and the second on its chosen day ("Thursday shop"). Shown quietly like dinner; they count as something planned when Empty days is off. Tapping one opens the Shop tab on that week's list.

## 0.22.3
- Calendar: each event change says which calendar it was locked for, and the server drops changes for a calendar that's since been replaced (e.g. from a phone that was offline during "Start a new calendar"), instead of keeping events nobody can read or delete.
- Calendar: a damaged saved code on a phone goes back to the unlock screen instead of "Unlocking…" forever; codes for replaced calendars are removed from the phone; pulling down inside an open panel no longer opens the month grid behind it.

## 0.22.4
Changes from an independent review of the calendar's encryption.
- Adding a phone: the QR code now holds just the calendar code, scanned inside the app where the phone supports it (Android), or typed or pasted. There's no join link any more. On an iPhone in Safari rather than the home-screen app, the unlock screen says so.
- Signing out (and deleting your account) removes the calendar code from the phone, after a warning. A phone never deletes its code by itself; if the code doesn't open the calendar, it says so.
- Setting up and starting again need a connection, and the code is only shown once it's really the household's. Events made for a replaced calendar are refused, with a message.
- Stronger protection for locked events and for imported backups.
- Clearer warnings on "Lock this phone" and "Start a new calendar". Pasted codes with spaces or line breaks work, and there's a tip about clipboard history.
- Privacy policy: copies of the code outside the app, signing out, people leaving, and backups.

## 0.22.5 (release)
- The calendar shows an orange "Beta" bar along the top: use it alongside your usual calendar for now.
- Released 0.22.0 to 0.22.5 to everyone, with the update notes condensed into one.

## 0.22.6
- Calendar: a + beside each day's heading in the list opens a new event already set to that date.

## 0.22.7
- Calendar: press and hold a day in the month grid to add an event on that date (a quick tap still jumps to the day). The grid's hint says so.
- Calendar: the "Empty days" switch is renamed "Show empty days".

## 0.22.8 (staging only: mockup)
- Life is hard opens on a flat-illustration fridge door (fridge.js): the calendar page (today's date and next events), tonight's dinner, a routines-left magnet, and placeholder notes and to-do board. Tapping an item zooms into it; "Fridge" goes back and zooms out. The handle swings the door open onto the shelves, then goes to Recipes. Respects reduced motion. Replaces the Routines | Calendar switch.

## 0.22.9 (staging only)
- The fridge door mockup is benched on its own branch (`fridge-door`); Life is hard is back to the Routines | Calendar switch, as released in 0.22.7.

## 0.22.10
- Test version only: a "Force update" button at the bottom of Settings clears the cached app and service worker and reloads, keeping saved data (sign-in, settings, calendar code). Clearing site data instead also removes the calendar code. Hidden on the live app.

## 0.23.0
- Your meals: add your own dinners (Recipes → Your meals, or "Add your own meal" when choosing a day's dinner). Name, serves, minutes, ingredients and an optional method (one step per line).
- Ingredients picked from the catalogue are priced (with the usual shop multipliers and ONS inflation), scaled to your portions, sorted into aisles and checked for allergies and dislikes. Typed-in ingredients (meat, a particular brand…) go on the shopping list under Other with their amounts as written, marked "Not priced".
- Your own meals are never chosen by "Choose for me" or "Another". Little ones get the general tips for their stage. Deleting a meal takes it off any day it was planned. Up to 100 meals of up to 40 ingredients; checked on the server and when importing a backup.

## 0.23.1
- Recipes search: typing redraws only the results under the box, not the whole screen (which rebuilt the box under your finger), and each recipe's row is worked out once, reused until something changes, and prepared in the background when Recipes opens. On a phone-speed CPU a keystroke went from about 130 ms to about 3–9 ms.

## 0.23.2
- Your meals: a suggestions list under the ingredient box as you type (catalogue matches with their aisle, plus "Add … as typed"). When nothing matches, near misses are offered as "Did you mean…" (swapped letters count as one slip), and Enter waits for a pick rather than adding the typo.
- Your meals: "Amount" with a choice of unit where it can be converted (each / g / kg, g / kg, ml / litres / spoons, spoons / g), using each ingredient's weight. Amounts are converted to the pack's unit behind the scenes, so they're priced and listed properly. Typed-in items start with a capital letter.

## 0.23.3
- Your meals: typed-in ingredients get an amount and a unit (each, g, kg, ml, litres, tsp, tbsp, tins, packs) instead of free text, so they scale with your portions and add up on the shopping list like catalogue ingredients (still not priced). Meals saved with a written amount keep it until edited. Changing a unit leaves the number as it is.

## 0.24.0
- Ingredient catalogue: 313 more base ingredients (421 in all) across every aisle: fresh fruit, veg and herbs; dairy, cheeses and plant drinks; chilled (tofus, tempeh, pastry); bakery; tins, jars and sauces; pasta, rice, grains, flours, baking, nuts and seeds; frozen; world foods; and spices. All vegetarian, each with a pack, a rough Aldi/Lidl-level price (shop multipliers and ONS inflation apply), allergens, and nutrition per 100 g (estimated from UK food composition data). Cheeses and sauces that are sometimes not vegetarian are flagged to check.
- Every ingredient now states its allergens ("none" included), and the recipe checker enforces it, along with aisle, pack, price, nutrition and unique names.
- Your meals show calories per person and macros, estimated from the listed ingredients (typed-in ones aren't counted).
- The spice rack & cupboard tracker lists what dinners and your own meals use, plus anything you've marked, rather than every cupboard item in the catalogue.

## 0.25.0
- Settings → Choose for me: "Include our own meals" (off by default; switching it on first explains that home-made meals don't have the little ones' step-by-step notes), with a Rarely / Sometimes / Often slider (an own meal weighted 0.3×, 1× or 3×, like a favourite). Own meals still count as one kind of dinner for variety, and are never used for theme nights or quick meals.
- "Dinners it can pick": tick boxes for every dinner, grouped by type, with search and tick/untick all. Unticked dinners stay in Recipes and can be chosen by hand, but aren't picked by "Choose for me", "Shuffle" or "Another" (unless nothing's left). The same switch is on each recipe's page.
- The week shows a small "Your meal" label on your own meals.

## 0.25.1
- Ingredient allergens, after an independent review of the new catalogue: English mustard and (most) corn tortillas contain gluten; korma paste contains coconut; may-contain additions for chocolate (soya), plant-based products (coconut), dairy-free cheese (nuts, soya), almond butter (peanuts), vegetarian Worcestershire-style and barbecue sauces, dried pasta (egg), bakery breads (sesame, soya) and spice blends (celery, mustard). Nori notes that it may contain shellfish or fish.
- The checker now refuses an allergen listed as both "contains" and "may contain".

## 0.25.2
- Ingredients, from the second review: "check it's vegetarian" flags on gravy granules, barbecue sauce, frozen roast potatoes (duck or goose fat), refried beans (lard) and reduced-fat crème fraîche and soured cream (gelatine); the free-range flag on egg pastas, egg noodles and brioche. Nutrition corrected for Quorn mince (salt), smoked tofu, English mustard, nori, pearl barley and popcorn (UK carbs exclude fibre) and corn-and-wheat tortillas. Ghee and curry paste prices raised; artichoke hearts named as in brine.

## 0.25.3
- Choosing a dinner: "Your meals" is a folded group (with a count) above "All dinners". Tap to open; it stays the way you left it while the app's open. A search looks inside it too.

## 0.25.4
- Add your own meal: while the household hasn't answered the allergy question (the same rule as the settings cog's glow), a small note under the ingredients says own meals are checked for allergies, with a "Set allergies" link to the allergy box in Settings. The meal being added is kept and picks up where it left off. Gone for good once allergies are set or "No allergies in our household" is tapped.
- The amount box in the editor is a little wider.

## 0.25.5
- Choosing a dinner: "Your meals" is a tile of its own (bold name, a count bubble, a round chevron beside the words that turns when it opens, and "Show"/"Hide"), with your meals and "Add your own meal" inside it, instead of a heading-like line.

## 0.25.6
- The week: own meals show a small green "User created" stamp (outlined, uppercase, tilted slightly) in the top line of the card, instead of the "Your meal" label. It sits beside "Tonight" on tonight's dinner.

## 0.25.7 (release)
- Released 0.22.8 to 0.25.6 to everyone, with the update notes condensed into one: Your meals, the 421-ingredient catalogue (after two independent reviews), "Choose for me" settings, faster recipe search, and the allergy reminder when adding a meal. (The fridge-door mockup was benched before release; the Force update button only appears on the test version.)
- Privacy policy: your own meals are listed among what's stored about a household.

## 0.25.8
- "Make it my own" on every app recipe: opens the own-meal editor with a copy (named "… (my version)", serves your household's portions) of the ingredients as you'd cook them (swaps and allergy changes included, amounts scaled), the minutes and the method (little-ones-only lines left out). Nothing is saved until you tap Save; the app's recipe is never changed. A note says it's a copy and to check cooking times if the main ingredient changes (meat and fish cooked right through).

## 0.25.9
- Terms of use (30 November 2026): a "Your own meals" point under food safety (meals you add or change aren't checked; typed-in ingredients aren't checked for allergies; method, cooking times and food safety are yours; meat and fish cooked right through) and a "The calendar (beta)" section (locked so we can't read it or recover it if the code is lost; use alongside your usual calendar for now). The in-app key points and About → food safety say the same.

## 0.26.0
- The communal pot (bottom of Tonight): one shared pot of soup for everyone using FoodIsHard. One ingredient from the catalogue a day each (with suggestions as you type, or "Surprise me"); a pixel-art cauldron coloured by what's in it, with bubbles, steam and a fire; the week's soup gets a name from its top ingredients, the same for everyone; a fresh pot every Monday, with recent weeks under "Served before".
- Anonymous by design: the server keeps only counts per ingredient per week (about ten weeks). The once-a-day limit uses a salted one-way code from the email and date, deleted the next day. Ingredients are checked against the catalogue. The privacy policy says so.
- Updates to a small extra.

## 0.26.1
- The communal pot: soup colour comes from what each ingredient is (tomatoes red, spinach green, chickpeas beige…), falling back to its aisle; a curved highlight on the pot. Unusual additions always make the soup's name, however few.
- Updates to a small extra.

## 0.26.2
- The communal pot: rounded, dithered shading with a curved glint (no flat grey block); an empty pot is blue water with a few bubbles, until the first ingredient goes in; handles and legs show in dark mode; the ingredient labels are centred.

## 0.27.0
- Pixel-art icons: all 39 of the app's icons redrawn on a 12 x 12 grid in the current text colour (crisp edges, light and dark). The line icons are kept as a fallback (PIXEL_ICONS_ON in core.js).
- The communal pot's footnote: "Everyone using the app can add to this once a day. New pot every Monday."

## 0.27.1
- Fix: the small pot on Tonight stayed as water until the pot was opened and never redrew. It now fetches the pot quietly when Tonight shows (at most every two minutes) and redraws in place, including straight after you add something. Slightly bigger, so the soup's colour shows.

## 0.27.2
- Icons: all 35 redrawn as colour pixel art in the communal pot's style (16 x 16, outlined in the app's ink colour, shaded lower-right and lit upper-left), using the app's palette: its greens, terracotta, cream and warm greys. Charcoal parts lighten in dark mode. Drawn once per size and reused. The one-colour pixel set from 0.27.0 is replaced; the line icons stay as the fallback (PIXEL_ICONS_ON in core.js).

## 0.28.0
- Retro mode (Settings → Appearance, stored per phone, off by default): the colour pixel icons, FoodIsHard's own pixel font ("FIH Pixel", 126 characters, built by tools/pixel_font.py into a 3 KB woff), square corners, hard pixel shadows and pressed-in buttons, and slightly smaller big headings so they fit. Off, the classic line icons and fonts are back. The communal pot stays pixel art either way.
- Pixel icons: a rounder cog and a round magnifying glass.

## 0.28.1
- Retro mode restyled from 8-bit to 16-bit: a bold version of the pixel font (strokes widened one pixel, gaps kept open) for headings, buttons and labels, with soft drop shadows; bevelled panels lit from above; glossy buttons with a shine band that press down; gently rounded corners; soft shadows instead of hard black ones; a faint checked background; bevelled nav bar and sheets.
- Retro mode: a pixel version of the logo (the smiling bowl, steam and drop on its green tile). Small details in pixel icons (faces, keyholes, steam) now sit flat on the shape underneath.
- The communal pot's tile on Tonight is the same card as the shopping list's (same width, icon box and "Open").

## 0.28.2
- Removed the description under the Retro mode switch in Settings.

## 0.28.3
- Updates to a small extra.

## 0.28.4 (release)
- Updates to a small extra.
- Admin panel: a switch that lifts the communal pot's limits for that admin only, for testing.

## 0.28.5
- Updates to a small extra.

## 0.28.6
- Updates to a small extra.
- Admin testing tools for the communal pot, shown only while that admin has the pot's limits off.

## 0.28.7
- Updates to a small extra.

## 0.28.8
- Admin pot testing tools: each one sets a single state, and they work at night.

## 0.28.9
- Updates to a small extra.

## 0.28.10
- Updates to a small extra.

## 0.28.11
- The version number at the bottom of Settings is now a small tile.
- Updates to a small extra.

## 0.28.12
- Updates to a small extra.

## 0.28.13
- Updates to a small extra.

## 0.28.14
- Admin "See it as a new household" preview: the communal pot is there too, look-only (nothing goes in).

## 0.28.15
- Updates to a small extra.

## 0.29.0
- Updates to a small extra.

## 0.29.1
- The communal pot shows a short note the first time it's opened on a phone (dismissed with "Got it").

## 0.29.2
- Updates to a small extra.

## 0.30.0
- Updates to a small extra.

## 0.30.1
- Updates to a small extra.

## 0.30.2
- Updates to a small extra.

## 0.30.3
- Updates to a small extra.

## 0.30.4
- Updates to a small extra.

## 0.31.0
- Admin: testing tools.
- Updates to a small extra.

## 0.32.0
- Updates to a small extra.
- Admin sandbox: more testing tools.

## 0.32.1
- Updates to a small extra.

## 0.32.2
- Admin: the sandbox and the "No pot limits for me" switch moved from the admin panel to the bottom of the communal pot (admins only), and redraw the pot as you use them.

## 0.32.3
- The communal pot opens as a shorter sheet (60% of the screen, scroll for the rest) and its pixel art is drawn a size smaller (4 screen pixels per pixel, every pixel where it was).

## 0.32.4
- Updates to a small extra.

## 0.33.0
- Updates to a small extra.

## 0.33.1
- Updates to a small extra.

## 0.33.2
- The communal pot lists everything that's gone in (the first six, then "Show all").
- Updates to a small extra.

## 0.33.3
- Updates to a small extra.

## 0.33.4
- Updates to a small extra.

## 0.33.5
- Updates to a small extra.

## 0.33.6
- Updates to a small extra.

## 0.33.7
- Security and reliability fixes from an independent review of the communal pot.
- Privacy page: clearer wording about the pot's one-way codes, and they're now deleted when someone leaves, is removed, or their household is deleted.
- The communal pot's days and weeks follow UK time.
- The "Update ready" card shows each note once.
- Admin: reset everyone's progress in a small extra.
- Updates to a small extra.

## 0.33.8
- The communal pot's code is split into smaller files (pot.js, plot.js, quest.js, sandbox.js), each with one job. No change to how it works.
- Updates to a small extra.

## 0.33.9
- Admin: the testing sandbox (and its "no limits" and odds tools) only appears, and only works, on the test version.

## 0.33.10
- Updates to a small extra.

## 0.33.11 (release)
- Updates to a small extra.

## 0.38.3
- Calendar: in Private for me you can also log symptoms, mood, flow and a note for any day, if you want to. It's off unless you turn it on. With it on, tapping a day opens it (Period, flow, symptoms, mood, note); with it off, a tap marks a period day as before. Turning it off keeps what's logged. All of it stays on the phone and goes into backups.

## 0.38.2
- Calendar: Private for me can also show estimated fertile days, if you turn it on. It's worked out from your dates only, so it's a rough guide. Ovulation is taken as about 14 days before the next period; fertile days are the 5 before it and the day after, widened by how much the cycle varies. Off by default; goes into backups.

## 0.38.1
- Calendar: in Private for me, you can set your usual cycle and period length yourself, or leave them to be worked out from your dates. A length she sets is used for the predictions; the window still widens if her dates vary more. Both go into backups.

## 0.38.0
- Calendar: "Private for me", in the calendar's ⋯ menu. Anything kept there stays on your own phone and is never sent to FoodIsHard, with a locked backup file for moving to a new phone. It's a period tracker: it predicts the next period from the person's own dates (no fertility guesses), can show small dots on their own calendar and a heads-up on their Today screen, and points to NHS advice when a pattern calls for it. Signing out deletes it from the phone (with a warning). Privacy policy updated ("Kept only on your phone").

## 0.37.0
- Calendar: a new Month view. Switch between List and Month at the top of the calendar, and swipe the month sideways to move between months. Tap a day to see everything on it underneath, or press and hold a day to add to it. Each phone remembers which view it was on.

## 0.36.1
- Updates to a small extra.

## 0.36.0
- Updates to a small extra.

## 0.35.14
- Admin testing tools: the live app no longer downloads their screen code, and their pet shortcuts only work on the test version. Their server tools were already refused on the live app; a test now checks every one.

## 0.35.13
- Updates to a small extra.

## 0.35.12
- Updates to a small extra.

## 0.35.11
- Updates to a small extra.

## 0.35.10
- Updates to a small extra.

## 0.35.9
- Updates to a small extra.

## 0.35.8
- Updates to a small extra.

## 0.35.7
- Updates to a small extra.

## 0.35.6
- Test version: admin tools tidied.

## 0.35.5
- Updates to a small extra.

## 0.35.4
- Test version: fix for an admin tool losing its settings.

## 0.35.3
- Updates to a small extra.
- Test version: admin tools tidied.

## 0.35.2
- Updates to a small extra.

## 0.35.1
- Updates to a small extra.
- Test version: more admin tools.

## 0.35.0
- Updates to a small extra.

## 0.34.3
- Saag paneer reworked: cumin seeds sizzled in oil and butter before the onion, more onion, garlic and ginger, tomato purée, the spinach cooked down uncovered with no added water and blended only roughly, then finished with single cream and butter (left out for dairy-free) and properly seasoned. The yoghurt is now served on the side. 40 minutes.
- Granulated sugar is a cupboard item, so a pinch in a recipe no longer puts a bag of sugar on the shopping list.

## 0.34.2
- Saag paneer (and saag tofu): the onion cooks until golden, a pinch of sugar goes in with the salt after the baby's portion is taken out, and the lemon is only added if it needs it. 5 minutes longer.

## 0.34.1
- New ingredient: frozen jacket potatoes (Frozen aisle, pack of 4). The microwave jacket potato recipe uses one per person instead of 250g of floury potatoes, cooks it from frozen as the pack says, and says how to use a fresh baking potato instead.

## 0.34.0
- Calendar: deleting a repeating event asks whether to take out only that day, that day and every one after, or every time. Single days are kept with the event, locked like the rest of it.
- Aisle order can be set per shop (chips at the top of the Aisle order sheet). A shop without its own order uses the usual one; "Same as usual" puts it back. The Shop tab uses a shop's own order when that shop's tab is picked.

## 0.33.14
- The invite message says how to add the app to the home screen on iPhone (Share, then Add to Home Screen) as well as Android.

## 0.33.13
- The communal pot no longer has a line of small print at the bottom.

## 0.33.12
- Fix: a phone could pick up part of an update (new app code with an older stylesheet or pet code), which showed old styling and "is not a function" errors. The offline copy now asks for each file at its exact version and refuses to keep a set whose stylesheet, app code and pet code don't all match; and if a phone ever opens with a mix, it clears its offline copy and reloads once (data and calendar code stay).
- Newer pieces of the communal pot are checked before they're used.
- tools/bump_version.py sets the version everywhere it's written.
