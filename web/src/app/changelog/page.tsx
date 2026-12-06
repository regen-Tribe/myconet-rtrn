import Link from 'next/link'

// MyCoNet core release notes. A community's own history before v4.0.0 is in its instance/log.md.
// ENTRIES is written by the release (web/scripts/release.mjs) from the notes in changes/: don't add to it in a change.
const ENTRIES = [
  {
    version: 'v4.170.0',
    date: '2026-12-06',
    title: 'Your stay shows five steps, and its to-do is your next step; Stays: apply to the apprentice program from the booking form',
    items: ['Your stay is one line again. When the stay needs something from you, the button says it ("Pay the rest", "Finish booking by…").', 'A stay that needs something from you is your next step, with five steps showing where it is: Request · Confirmed · Booked · Paid · Here.', 'The stay\'s private page shows the same five steps and is named after the step you\'re on.', 'Someone booking a stay can read about the apprentice program and apply in three short questions, then go back to their booking with every answer kept.'],
  },
  {
    version: 'v4.169.0',
    date: '2026-12-06',
    title: 'Your stay shows five steps, and its to-do is your next step',
    items: ['Your stay is one line again. When the stay needs something from you, the button says it ("Pay the rest", "Finish booking by…").', 'A stay that needs something from you is your next step, with five steps showing where it is: Request · Confirmed · Booked · Paid · Here.', 'The stay\'s private page shows the same five steps and is named after the step you\'re on.'],
  },
  {
    version: 'v4.168.8',
    date: '2026-12-06',
    title: 'Roles & guides: only guides show as guides; a circle\'s other notes fold into one row',
    items: ['On a circle\'s Roles & guides tab, only the notes in its guides folder show as guides. The circle\'s other notes (plans, research, references) are in one folded row, Other notes, that opens when you click it.'],
  },
  {
    version: 'v4.168.7',
    date: '2026-12-06',
    title: 'Old look cleanup, part 8: the shared shell, and the old look\'s switches',
    items: ['Behind the scenes: the menu, top bar, sign-in pages, Join and the shared parts keep only the current look, and the switch for the old look is gone. Nothing changes on screen.'],
  },
  {
    version: 'v4.168.6',
    date: '2026-12-06',
    title: 'Old look cleanup, part 7: Operations',
    items: ['Behind the scenes: Operations (the board, a task\'s page and the task window) keeps only the current look. Nothing changes on screen.'],
  },
  {
    version: 'v4.168.5',
    date: '2026-12-06',
    title: 'Old look cleanup, part 3b: Circles',
    items: ['Behind the scenes: the Circles pages keep only the current look. Nothing changes on screen.'],
  },
  {
    version: 'v4.168.4',
    date: '2026-12-06',
    title: 'Stays: fixes from the end-to-end test',
    items: ['A last-minute stay\'s hold and deposit date end on the arrival day at the latest.', 'After paying the rest, a guest sees and gets "You\'re coming!", not "Almost booked!".', 'The private page shows the place\'s price, with what work-trade hours take off on the Work-trade line.'],
  },
  {
    version: 'v4.168.3',
    date: '2026-12-06',
    title: 'Old look cleanup, part 6: Members and Meetings',
    items: ['Behind the scenes: Members and Meetings keep only the current look, and the Members page asks the database for less. Nothing changes on screen.'],
  },
  {
    version: 'v4.168.2',
    date: '2026-12-06',
    title: 'Old look cleanup, part 5: Dashboard and Calendar',
    items: ['Behind the scenes: the Dashboard and the Calendar keep only the current look, and the Dashboard loads faster (2 database queries instead of 14). Nothing changes on screen.'],
  },
  {
    version: 'v4.168.1',
    date: '2026-12-06',
    title: 'Old look cleanup, part 4: Bookings and Governance',
    items: ['Behind the scenes: Bookings and Governance keep only the current look. Nothing changes on screen.'],
  },
  {
    version: 'v4.168.0',
    date: '2026-12-06',
    title: 'Circles keep their roles, responsibilities and guides, written in the portal or the second brain; Stays: work-trade from a month, couples on work-trade, and the apprentice price',
    items: ['A circle\'s tab Manuals & guides is now Roles & guides. It shows each role with what it looks after. A lead\'s role is split into roles, like a circle into subcircles, each with who holds it and about how long it takes a day or a week; every role lists its responsibilities, each with its steps. Guides are for everyone who uses the circle\'s spaces or work.', 'Circle leads and subcircle leads add roles (on their own or inside a lead\'s) and responsibilities and edit them in the portal, each on its own; a responsibility\'s steps can come from a .md, .txt or .pdf file. Each save goes into the second brain with their name, so every change can be seen and undone.', 'Stays: a community can give the dorm bed for full work-trade hours only from a set length of stay; a shorter stay keeps the discount for every few hours.', 'Stays: an apprentice price a month, used only once the team sets a stay\'s type to Apprentice. The booking\'s hours step can link the apprentice program.', 'Stays: the type of a stay is never worked out as Apprentice any more; only the team sets it.', 'Stays: the team\'s price breakdown shows what work-trade hours really take off, in one line, and a food-only total no longer says it includes VAT.'],
  },
  {
    version: 'v4.167.3',
    date: '2026-12-06',
    title: 'Old look cleanup, part 3: Blueprint and About',
    items: ['Behind the scenes: the Blueprint and the About page keep only the current look. Nothing changes on screen.'],
  },
  {
    version: 'v4.167.2',
    date: '2026-12-06',
    title: 'Old look cleanup, part 2: Map, Admin and Home',
    items: ['Behind the scenes: the Map, Admin and Home keep only the current look. The old long Home tour (/home?tour=1) is gone; /home takes you to your Dashboard, or to the Welcome when you\'re signed out.'],
  },
  {
    version: 'v4.167.1',
    date: '2026-12-06',
    title: 'Old look cleanup, part 1: Agreements, Join and Achievements',
    items: ['Behind the scenes: Agreements, Join and Achievements keep only the current look. Nothing changes on screen.'],
  },
  {
    version: 'v4.167.0',
    date: '2026-12-05',
    title: 'Up-to-date foundations: Next.js 16.5, the Cloudflare adapter and the PDF reader',
    items: ['Behind the scenes, MyCoNet now runs on the newest Next.js and Cloudflare tools, which close a set of published security issues. Nothing should look different.'],
  },
  {
    version: 'v4.166.7',
    date: '2026-12-05',
    title: 'Design review leftovers: one word per idea in Operations, a calmer switch on The space',
    items: ['Operations says Watch and Watching everywhere, offers to help read Proposed and Declined, and the assistant is called the assistant.', 'The space\'s Places · Map · My bookings switch darkens the word on hover, like Members.', 'Older forms\' fields have the same soft pale fill as Edit profile.'],
  },
  {
    version: 'v4.166.6',
    date: '2026-12-05',
    title: 'Meetings waiting for a lead stay with the leads; a stay link leaves a used account alone',
    items: ['A meeting waiting for a lead is seen by the leads and the person who added it, and by everyone else once it\'s placed.', 'The account step on a stay\'s private link only sets a password on an account nobody has signed in to yet.'],
  },
  {
    version: 'v4.166.5',
    date: '2026-12-05',
    title: 'Sign-in always lands on the portal, and the server\'s own calls stay with the server',
    items: ['After signing in you always land on a page of the portal, and the portal now tells browsers not to show it inside another site.'],
  },
  {
    version: 'v4.166.4',
    date: '2026-12-05',
    title: 'Your stay shows what\'s still to pay, and its tag is never cut',
    items: ['The Your stay button in the menu shows its whole tag: when it doesn\'t fit beside the dates it goes on a second line.', 'If you booked a stay and something is still to pay, the button turns green and says "Pay the rest" with the amount.'],
  },
  {
    version: 'v4.166.3',
    date: '2026-12-05',
    title: 'My dashboard shows a running event as "Happening now", and the next one after it',
    items: ['While an event is running, My dashboard says "Happening now" and when it ends, instead of "Next event" with the day it started.', 'The next event shows again after a long event ends. Before, the card could disappear for the rest of the day.'],
  },
  {
    version: 'v4.166.2',
    date: '2026-12-04',
    title: 'A guest who booked a stay signs up without typing their name and email again',
    items: ['If you opened your stay\'s private link, the portal\'s Sign up and Sign in already have your name and email, and Sign up makes your account straight away (no email to wait for).', 'Someone who set their password another way no longer sees "Choose a password" on their stay.'],
  },
  {
    version: 'v4.166.1',
    date: '2026-12-04',
    title: 'People\'s side panel shows log times in the community\'s time zone',
    items: ['In People, the side panel\'s log shows the same times as the stay page (the community\'s time zone, not your device\'s).', 'People\'s cards on a phone show phone numbers grouped, like the grid and the stay page.'],
  },
  {
    version: 'v4.166.0',
    date: '2026-12-04',
    title: 'Joining asks who sees you, then you confirm',
    items: ['Joining now has a Who sees you screen before You\'re in: pick Shared or Private, then Confirm and join.', 'You\'re in says back what you chose, with a Change link, instead of a switch that saved as soon as you touched it.'],
  },
  {
    version: 'v4.165.0',
    date: '2026-12-04',
    title: 'Pay with Wise opens with the amount filled in',
    items: ['Stays (communities that turn it on): Pay with Wise opens the community\'s Wise page with the amount and your booking reference already filled in, for the deposit, the rest or the whole stay.', 'The team no longer has to make a Wise link for every stay; a link they paste still wins.'],
  },
  {
    version: 'v4.164.0',
    date: '2026-12-04',
    title: 'The next step shows only what\'s yours (a community switch)',
    items: ['Communities that turn on "nextStepMine": your next step is now only something that\'s really yours: a person waiting on you (with their name and photo), a review of a stay you just left, your late tasks, a task due today or tomorrow, or a profile under 60%.', 'When nothing like that is waiting, there\'s no next-step card, and the card takes one line each for the title and the detail.'],
  },
  {
    version: 'v4.163.3',
    date: '2026-12-03',
    title: 'Send the link again" on a fully paid stay sends "You\'re coming!',
    items: ['For a stay that\'s fully paid, the team\'s "Send the link again" now sends the guest the "You\'re coming!" email with their private link, not the "we got your request" one.'],
  },
  {
    version: 'v4.163.2',
    date: '2026-12-01',
    title: 'WhatsApp opens with a hello, signed by whoever sends it',
    items: ['The WhatsApp buttons on a stay now open the chat with a first line already typed, like "Hey Ana, Alban from Protopia here. Just saw your application". You finish the message in WhatsApp.'],
  },
  {
    version: 'v4.163.1',
    date: '2026-11-30',
    title: 'Stays: link emails say whether they went out, People follows a checked payment, a clearer cancel',
    items: ['Stays (communities that turn it on): after a booking request, the screen says whether we could email your private link, and \\"Send it again\\" says whether it went out; in Admin, \\"Private link: Sent\\" means the email really went out.', 'Stays: after \\"Check payment\\" in People\'s side panel, its money and log update right away, and every stay gets the price list\'s estimate as a starting total.', 'Stays: \\"Yes, cancel\\" says \\"Cancelling…\\" and can\'t be tapped twice; a cancelled stay that was paid says what was paid and what becomes of it; paying the whole stay offers both Wise links; Finish booking says VAT once.'],
  },
  {
    version: 'v4.163.0',
    date: '2026-11-30',
    title: 'Stays: work-trade under the full hours lowers the price; the stay page fits a 1024-wide screen',
    items: ['Stays (communities that turn it on): work-trade under the full hours can take a set amount off the price for every few hours a week, pro rata for shorter stays, in the booking, the stay page and the team\'s views. A community sets it with stays.food.everyHours and offPerMonth; it\'s off by default.', 'Stays: a total the team sets says when VAT is included, and a cancelled stay with nothing paid says so once.', 'Stays: the stay page fits a 1024-wide screen, phone numbers are grouped for reading, and \\"Own job or projects\\" is one of the work-trade answers.'],
  },
  {
    version: 'v4.162.0',
    date: '2026-11-29',
    title: 'Stays: Your account in the booking, one money breakdown, People on a phone, and the booking QA pass',
    items: ['Stays (communities that turn it on): booking has a Your account step (an account with email and password, or continue as a guest); the first opening of the stay link says your account is ready, and the stay page offers Sign in.', 'Stays: a stay\'s money is said once, in Deal and payment: a deal the team set beats the price list, the estimate says when VAT is included, stays booked before the portal show where their money is kept, and admins set or change a total without approving again.', 'Stays: booking says VAT out loud, Change goes back to the summary, work-trade adds up for a private room, the step count stays steady, prices are never cut off and place photos load fast; after sending you see your reference and can ask for the email again.', 'Stays: People works on a phone (cards, a side panel in the stay page\'s order, Approve and Decline there), test accounts are left out of every count, and the next action follows what the guest already did.', 'Stays: emails and the stay\'s pages say the same thing at each step; Finish booking shows your answers with Change and says what happens to what you paid if you cancel.', 'The top bar shows your name and photo straight away.'],
  },
  {
    version: 'v4.161.3',
    date: '2026-11-29',
    title: 'Balance reminders 3 days before arrival, then once more',
    items: ['Guests are reminded of what\'s still to pay 3 days before they arrive, and once more a day later if it\'s still unpaid.'],
  },
  {
    version: 'v4.161.2',
    date: '2026-11-29',
    title: 'Arrived can be undone, and the on-site numbers explain themselves',
    items: ['After Arrived in Bookings › Arriving & leaving, Undo shows for a few seconds; later, the stay page\'s More has "Not arrived yet", which puts back the status it had.', 'Arriving & leaving\'s tab counts each person once; someone who comes and goes within the week says so in both lists.', 'People says why the dashboard\'s "On site now" differs from the On site chip (it counts by dates), naming who makes the difference.', 'Beds sort 1, 2 … 10 on Manage places\' Map too, and on a phone the assistant button no longer covers the last leaver, nor the More menu the screen\'s edge.'],
  },
  {
    version: 'v4.161.1',
    date: '2026-11-29',
    title: 'Agreements\' filters use the same words as the cards',
    items: ['On Agreements\' admin page the filters read Proposed and Declined, the same words as each agreement\'s status, and the chosen filter is dark again so you can read it.'],
  },
  {
    version: 'v4.161.0',
    date: '2026-11-29',
    title: 'Stays: guests sign their agreements, daily jobs run on their own; Edit profile with an eye on every tab',
    items: ['Stays (communities that turn it on): Finish booking\'s \\"I agree\\" asks for your full name and a signature drawn with a finger or a mouse; the team sees both on the stay\'s page.', 'Stays: the morning jobs (Ready to arrive, hold reminders and releases, the team\'s summary) run on their own each morning in the community\'s time zone.', 'Stays: booking fits a laptop screen, Who sees you shows your profile as members see it, and the private link asks you to choose a password first; your stay\'s page shows the deal the team wrote and a full progress bar once you\'re here.', 'Edit profile (with the design review): one field layout, nicer boxes, and the eye on every tab; your own profile shows what members see first.'],
  },
  {
    version: 'v4.160.0',
    date: '2026-11-29',
    title: 'One calendar for who stays where',
    items: ['Bookings is the one calendar for who stays where; Manage places is for the rooms, beds, tools and spaces.', 'A shared room shows both guests, each on their own line, and names stay in view when you scroll.', 'The month arrows open each month on its 1st; test accounts no longer show in Bookings.', 'Arriving & leaving has an Arrived button, and a name opens the person\'s side panel.'],
  },
  {
    version: 'v4.159.0',
    date: '2026-11-29',
    title: 'Report a bug, with a picture of the screen',
    items: ['"Report a bug" in the menu under your name: say what went wrong, or ask for a feature, and a picture of your screen goes with it so the team sees what you mean. You see the picture first and can leave it out.', 'Admins find them in Admin › Reports, with a line in the bell while one is new.'],
  },
  {
    version: 'v4.158.1',
    date: '2026-11-29',
    title: 'One word per idea on every screen',
    items: ['Screens, emails and the second brain say "the {community} Portal" instead of MyCoNet, "a steward" for who reads a join application, "the assistant" instead of "the agent", and "Proposed" for an offer waiting for an answer.'],
  },
  {
    version: 'v4.158.0',
    date: '2026-11-29',
    title: 'Stays: extra charges for food, laundry and more, counted in what\'s still to pay',
    items: ['A stay\'s Deal and payment has Extra charges - food, laundry or other, each with an amount and a note - counted in Still to pay.', 'Food is one tap at the community\'s rate - a day, a week or the whole stay.', 'The guest\'s private page counts them in Pay the rest and says what they\'re for.'],
  },
  {
    version: 'v4.157.0',
    date: '2026-11-29',
    title: 'Every circle field shows the circles\' seals',
    items: ['Choosing a circle (for a task, a meeting, an event or a place on the map) shows each circle with its seal, the same everywhere.'],
  },
  {
    version: 'v4.156.0',
    date: '2026-11-29',
    title: 'Operations board review: a window for every task, focus mode, tags, avatars and who added it',
    items: ['A task with subtasks opens in a window over the board too, with its subtasks at the bottom and Open full page.', 'Change a task\'s status in its window and the card moves on the board straight away.', 'Focus mode shows only To do, In progress, Review and Done.', 'Tags on tasks (e.g. Shopping list, Research), shown on the cards, with an All tags filter.', 'The back arrow from a task\'s page brings back the board\'s filters.', 'Assigned to shows each person with a round avatar and their full name, with a search.', 'Circle in a task\'s window shows each circle with its own icon.', 'Tags have delicate colours, one per tag.', 'Each task says who added it: a member, or the assistant from a meeting.'],
  },
  {
    version: 'v4.155.2',
    date: '2026-11-29',
    title: 'Dropdown arrows stay inside their frame',
    items: ['Every dropdown\'s arrow now sits inside its frame instead of being cut off at the edge.'],
  },
  {
    version: 'v4.155.1',
    date: '2026-11-29',
    title: 'The migration check catches two files with the same number',
    items: ['Updates check that no two database changes share a number, so none is skipped by mistake.'],
  },
  {
    version: 'v4.155.0',
    date: '2026-11-29',
    title: 'Stays, member tiers and who sees each part of a profile (communities that turn them on)',
    items: ['Nothing changes unless your community turns these on.', 'Stays (a new module, M20): book a stay from a public link with no account, place first and then the dates, and follow it on a private page; the team runs every request in Admin › People (a CRM with one next action per person) and every bed in Admin › Bookings (a calendar by bed); Finish booking takes the agreements, the deposit and "I paid"; emails for the guest and the team.', 'Member tiers: who is on site now, extended community, guest or explorer, read from stays and room bookings and corrected by the team.', 'Each person chooses who sees each part of their profile, with an eye on every Edit profile tab.', 'Stay with us, Join the portal and Your stay show as buttons on the Welcome, the Dashboard and the menu once Stays is on.'],
  },
  {
    version: 'v4.154.1',
    date: '2026-11-28',
    title: 'Rename a bigger task, and change its description',
    items: ['A bigger task\'s Settings panel (on its own page) now has its Name and Description, so you can rename it or change what it\'s about. Before, a bigger task\'s name couldn\'t be changed anywhere.'],
  },
  {
    version: 'v4.154.0',
    date: '2026-11-28',
    title: 'Add a meeting from a transcript you already have',
    items: ['Meetings › Add meeting now takes a recording or a transcript. Paste the transcript (or load a text file) and the meeting is in Meetings straight away; the assistant drafts its tasks within a couple of minutes, with no transcription step.', 'Meetings can only be added through the portal\'s own Add meeting page and the Fireflies connection.'],
  },
  {
    version: 'v4.153.0',
    date: '2026-11-28',
    title: 'High priority stands out on the board; Change a task\'s priority right on its card',
    items: ['Cards marked High priority now stand out on the board and on a task\'s page, with a warm yellow tint, an outline and a solid "High" badge. In the List they get a tinted row.', 'If you can edit a task, its card on the board (and on a bigger task\'s page) has a priority menu: No priority, Low, Medium or High. Pick one and it saves straight away, without opening the task.'],
  },
  {
    version: 'v4.152.3',
    date: '2026-11-28',
    title: 'The board shows five columns, and scrolls sideways for the rest',
    items: ['On a computer, the Operations board shows five columns at a time, wider and easier to read. Scroll sideways (trackpad, shift + mouse wheel, or the scroll bar) to reach the others; it settles on whole columns. Phones still show one column at a time.'],
  },
  {
    version: 'v4.152.2',
    date: '2026-11-28',
    title: 'High priority stands out on the board',
    items: ['Cards marked High priority now stand out on the board and on a task\'s page, with a warm yellow tint, an outline and a solid "High" badge. In the List they get a tinted row.'],
  },
  {
    version: 'v4.152.1',
    date: '2026-11-28',
    title: 'Idea subtasks show as tasks on a task\'s page',
    items: ['On a bigger task\'s page, a subtask in the Ideas column now shows as a subtask you can open, not as an empty "Community member · Offers · Wants" card.'],
  },
  {
    version: 'v4.152.0',
    date: '2026-11-28',
    title: 'Joining at once, in six short screens (communities that turn it on)',
    items: ['A community can make joining its portal instant: Welcome, then six short screens that each fit one phone screen, and you\'re in, with no application to wait on.', 'On "You\'re in" you choose yourself whether other members see you. Members, search and the counts show only people who said yes.', 'Who invited you is read from their invite link, and "Invite someone" copies your own.'],
  },
  {
    version: 'v4.151.0',
    date: '2026-11-28',
    title: 'Edit profile asks what brings you, daily work, experience, ideas, diet and allergies (communities that host people)',
    items: ['A community that hosts people can turn on a "You and <community>" tab in Edit profile: what brings you, your daily work, your experience with work exchange, farms or communities, ideas you\'d like to start (each one can become a task idea on the board), and your diet and allergies.', '"Keep me posted" (news and events by email) is a box on Edit profile\'s Links tab.', 'Diet and allergies are private: only you, admins, the people who host guests and the kitchen read them.'],
  },
  {
    version: 'v4.150.0',
    date: '2026-11-28',
    title: 'Pick your stay on a calendar that shows what\'s free, with prices and an estimated total',
    items: ['A place to stay shows its prices (a night, a week, a month) and a calendar of free and taken nights. Tap your check-in day, then your check-out day.', 'Once you pick dates you see an estimated total. It\'s an estimate; whoever approves your stay confirms the price.', 'The calendar shows free and taken nights only. Names are for the people who manage the place.', 'An admin can say that only admins approve a place\'s requests ("Only admins approve" in its Edit form).', 'Admins and circle leads set a place\'s prices in its Edit form, and see how many people and about how much on each request.'],
  },
  {
    version: 'v4.149.1',
    date: '2026-11-28',
    title: 'Joining asks "What are the areas you have experience with?"',
    items: ['Joining and Edit profile ask "What are the areas you have experience with?" instead of "What are you good at?".', 'Joining asks it once: the extra "Happy to share any?" row is gone. Offers are added in Edit profile.'],
  },
  {
    version: 'v4.149.0',
    date: '2026-11-28',
    title: 'An explorer\'s Dashboard says what the portal holds, and pages stop sliding sideways on phones',
    items: ['Before you join, your Dashboard first says what this portal is and what you\'ll find in it (Members, Calendar, The space, and working together once you\'ve joined), then the two steps to join. It fits one phone screen.', 'On a phone, pages no longer slide sideways when you scroll.'],
  },
  {
    version: 'v4.148.1',
    date: '2026-11-27',
    title: '"I lead" shows the same in both board views',
    items: ['The board\'s "I lead" filter now shows everything in the circles you lead, plus any task you lead or created, in both Tasks and All subtasks. Before, Tasks only showed tasks you led or created yourself. Admins see everything.'],
  },
  {
    version: 'v4.148.0',
    date: '2026-11-27',
    title: 'Add subtasks from a task\'s window',
    items: ['A task\'s window (from the board or Drafts to confirm) has a Subtasks box. Add a subtask, and a task on its own becomes a bigger task with its own page, holding this task and the new subtask. For a task that\'s already a subtask, new ones go beside it in its bigger task.'],
  },
  {
    version: 'v4.147.0',
    date: '2026-11-27',
    title: 'Operations remembers its filters when you come back',
    items: ['Filters on Operations — circle, subcircle, Due, person, role, late, drafts to confirm — and the tab you\'re on now stay when you open a task\'s page and press Back. They\'re kept in the page\'s address, so a link you share opens the same view too.'],
  },
  {
    version: 'v4.146.0',
    date: '2026-11-27',
    title: 'One New task button, opening the task window over the board',
    items: ['Operations has one New task button instead of two. It opens the task window over the board with every field — name, status, person, priority, due date, circle, subcircle, part of, notes — and Add task saves it. Leave "Part of" empty for a task on its own, or pick a task to make it a subtask. A link in the window still starts a bigger task with its own page.'],
  },
  {
    version: 'v4.145.0',
    date: '2026-11-27',
    title: 'Circle leads can change who leads their circle',
    items: ['On a circle\'s page, admins and that circle\'s leads can now add a lead (+ Add lead) or remove one (Remove on the lead\'s card). A member made a lead becomes a circle lead; a circle always keeps at least one lead unless an admin removes it.'],
  },
  {
    version: 'v4.144.0',
    date: '2026-11-27',
    title: 'See your own tasks, or someone else\'s, on the board',
    items: ['The Operations board\'s filters have a person menu, next to Due. Pick My tasks to see only what\'s assigned to you, or pick someone to see what they\'re responsible for. A task card shows when that person leads it or has one of its subtasks.'],
  },
  {
    version: 'v4.143.0',
    date: '2026-11-27',
    title: 'Filter the board by when things are due',
    items: ['The Operations board\'s filters have a Due menu, next to Subcircle, to show only what\'s due today or within 3, 7, 14, 30 or 90 days. A task card shows when its own deadline, or one of its open subtasks, falls in that range.'],
  },
  {
    version: 'v4.142.0',
    date: '2026-11-27',
    title: 'Any edit to a draft confirms it',
    items: ['Changing a draft anywhere (moving it on the board, changing its status on a project\'s page, or marking your own task done) now confirms it, so the Draft pill goes away. Before, some of these left it showing.'],
  },
  {
    version: 'v4.141.2',
    date: '2026-11-25',
    title: 'Small touches in Start joining',
    items: ['An opened value keeps its number beside its name.', '"What would you like to receive?" suggests skill sharing: "e.g. Marketing advice, a listening ear".'],
  },
  {
    version: 'v4.141.1',
    date: '2026-11-25',
    title: 'I agree to honor these values; Each step of Start joining fits your phone screen; Join the community, not an application',
    items: ['In Start joining and on About, the values button says "I agree to honor these values".', 'On a phone, each step of Start joining fits the screen; the page doesn\'t scroll.', 'The city picker stays still while you type.', 'The last button of Start joining says "Join the community", and explains you\'re part of the extended community even when you\'re not there in person.'],
  },
  {
    version: 'v4.141.0',
    date: '2026-11-25',
    title: 'Rename a task right where you edit it',
    items: ['A task\'s Edit fields in Drafts to confirm (and a meeting\'s action items) now start with its Name, so you can reword a suggested task. It saves when you click away or press Enter; Escape puts the old name back.'],
  },
  {
    version: 'v4.140.0',
    date: '2026-11-25',
    title: 'The home picker says "city"; Start joining, one question per screen',
    items: ['"Where do you call home?" asks you to type a city.', 'About you asks one question per screen, so each fits your phone; Back and Continue sit at the bottom like an app.', 'Step 1 lists the values as names; tap one to read it.', 'Softer, rounder cards and buttons, with a few pastel touches.'],
  },
  {
    version: 'v4.139.0',
    date: '2026-11-25',
    title: 'Pick your home town from a list, and add more than one',
    items: ['"Where do you call home?" suggests towns as you type; pick one, or keep what you typed.', 'You can add more than one place.'],
  },
  {
    version: 'v4.138.0',
    date: '2026-11-25',
    title: 'Start joining like a phone app, with clean pills',
    items: ['On a phone, each step of Start joining fills the screen, with Back and Continue always in reach at the bottom.', 'Pills are softer and borderless; a picked one turns dark with a check.', 'Fewer words: only what helps you answer.'],
  },
  {
    version: 'v4.137.0',
    date: '2026-11-25',
    title: 'Why a draft is suggested, in a small pop-up',
    items: ['A draft from a meeting has a Why? link on its "From …" line in Drafts to confirm. It opens a small window over the page with what was said and by whom, the meeting and its date, what the meeting was about, and the project manager\'s reasons, so you don\'t have to leave the page.'],
  },
  {
    version: 'v4.136.0',
    date: '2026-11-25',
    title: 'A task opens over the list you\'re on',
    items: ['Clicking a task in Drafts to confirm (or in a meeting\'s action items) opens its window over the page you\'re on, instead of taking you to another page. Cmd- or Ctrl-click still opens the task\'s own page.'],
  },
  {
    version: 'v4.135.0',
    date: '2026-11-25',
    title: 'Before joining, the Dashboard shows only the way in; A friendlier skills and interests picker, in pastels',
    items: ['Before joining, the Dashboard shows only your next joining step, not the community\'s tasks and proposals.', '"What best describes you?" offers the earlier choices again: Exploring, Living in or Looking for a community, Vision holder, Service provider, Land holder, Funder.', 'The place question is simply "Where do you call home?".', 'Picking what you\'re good at and curious about now works like Spotka: your picks on top, a search, and a pastel card for each group that opens to its pills.', 'A flame marks what\'s popular here.', '"What best describes you?" cards come in soft colours too.'],
  },
  {
    version: 'v4.134.0',
    date: '2026-11-25',
    title: 'Stewards see what the applicant told us',
    items: ['In Admin › Applications, an application shows the person\'s answers from About you, with a link to their profile.', 'The filter at the top of Applications shows which one is chosen.', 'After sending your application, the top of Start joining says "Back to Dashboard".'],
  },
  {
    version: 'v4.133.0',
    date: '2026-11-25',
    title: 'A note on a task, right where you edit it',
    items: ['When you open Edit on a task in Drafts to confirm (or a meeting\'s action items), there\'s now a Note box under the fields. It saves when you click away, and it\'s the same note you see in the task\'s window.'],
  },
  {
    version: 'v4.132.1',
    date: '2026-11-25',
    title: 'Declining a draft lowers the count',
    items: ['When you slide a Draft pill left to decline it, the count of drafts at the top of Drafts to confirm goes down straight away (and back up if you Undo).'],
  },
  {
    version: 'v4.132.0',
    date: '2026-11-25',
    title: 'Joining in two steps: Send at the end of About you',
    items: ['Start joining is two steps, Get to know us and About you; the last About you screen sends your application.', 'No more "Anything else?" box.'],
  },
  {
    version: 'v4.131.0',
    date: '2026-11-25',
    title: 'Good at, curious about: one picker, and a profile in seven tabs; A Welcome for visitors, and Start joining as one focused flow',
    items: ['Pick what you\'re good at and what you\'re curious about from groups of pills, with suggestions as you go.', 'Skills you\'re happy to share become your offers, so joining asks each thing once.', 'About you in Start joining is three short screens, with "What best describes you?" and your values as names.', 'Profiles and Edit profile have the same seven tabs; personality and signs are one tab, links another.', 'Matches now say when someone is good at what you\'re curious about.', 'Visitors land on a Welcome that says what the portal is for, with Create account and Sign in.', 'Start joining is one focused flow, one step per screen with Back and Continue.', 'The sign-in pages show the community\'s mark.'],
  },
  {
    version: 'v4.130.2',
    date: '2026-11-25',
    title: 'A decided draft stays decided when you fold its meeting',
    items: ['When you fold a meeting\'s drafts and open them again, the ones you approved or declined still say so, with Undo.'],
  },
  {
    version: 'v4.130.1',
    date: '2026-11-24',
    title: 'Working at the same time without clashing',
    items: ['Behind the scenes: a release now gets its version number when it ships, so several people can work on MyCoNet at once without their changes colliding.'],
  },
  {
    version: 'v4.130.0',
    date: '2026-11-24',
    title: 'Undo a decline; see where each draft came from',
    items: ['When you decline a draft (slide the Draft pill left), it now reads “Declined · Undo” until you reload the page, and Undo brings the task back exactly as it was. Approved drafts show “Approved · Undo” the same way.', 'Each draft shows where it came from: the meeting (a link to its notes), the date, and who said it.'],
  },
  {
    version: 'v4.129.0',
    date: '2026-11-24',
    title: 'Tasks remember who changed them',
    items: ['Behind the scenes, every task and project now records when it last changed and who changed it, so questions like “why is this a draft again?” can be answered.'],
  },
  {
    version: 'v4.128.0',
    date: '2026-11-24',
    title: 'See what a suggestion is based on',
    items: ['Each project manager suggestion now shows “Based on”: the meeting each task came from, with a link to its notes, and the line that was said and by whom.'],
  },
  {
    version: 'v4.127.0',
    date: '2026-11-24',
    title: 'Done on the far right, a subcircle filter, new subcircles from a task',
    items: ['On Operations every column sits on one row, with Done last on the far right.', 'Next to Circles, filter the board by subcircle.', 'A task’s Subcircle menu ends with “+ New subcircle…”: type a name and the task goes in the new subcircle. Circle leads and admins can do this.'],
  },
  {
    version: 'v4.126.0',
    date: '2026-11-24',
    title: 'The phone menu opens where your thumb is (design review)',
    items: ['On phones, Menu opens a sheet above the tab bar with only what the tabs don’t show; tap Menu again or pull it down to close it.', 'A calmer tab bar: grey icons, and a soft pill behind the page you’re on.', 'On computers the community’s name stays at the top of the menu when it scrolls. "My dashboard" is now "Dashboard".', 'Only for communities with the design review on.'],
  },
  {
    version: 'v4.124.0',
    date: '2026-11-24',
    title: 'A calmer, clearer look (design review)',
    items: ['Communities that turn on the design review get one page name in the top bar with a Back button, six text sizes, pills you can tell apart, no outlines, and calmer Operations, Members, Calendar, The space, Governance, Meetings, task and profile pages.', 'New people get a clear way in: get to know us, tell us about you, apply. Before joining, every locked thing says how to open it.', 'Off for every community until it sets "designReview": true.'],
  },
  {
    version: 'v4.123.0',
    date: '2026-11-23',
    title: 'Later has its own column',
    items: ['Later is now a status with its own column on the board, just before Ideas. The Later button moves a task there, and you can pick Later in any status menu.', 'Later tasks stay visible, and the project manager still looks at them when new work comes in.'],
  },
  {
    version: 'v4.122.0',
    date: '2026-11-23',
    title: 'A task can be an Idea',
    items: ['Status now has “Idea”. A task set to Idea sits in the board’s Ideas column, and you can drag it there and back.'],
  },
  {
    version: 'v4.121.0',
    date: '2026-11-23',
    title: 'Circle notes in the second brain stay up to date',
    items: ['The project manager’s notes about each circle now save even when two updates to the second brain happen at the same moment.'],
  },
  {
    version: 'v4.120.0',
    date: '2026-11-23',
    title: 'Review again',
    items: ['In To decide, “Review again” asks the project manager to look at everything pending right away, with what you just decided, and suggest again.'],
  },
  {
    version: 'v4.119.0',
    date: '2026-11-22',
    title: '“Part of” offers the right tasks',
    items: ['When you choose the task something is part of, the list shows only tasks in its circle, or in its subcircle when one is chosen, so subtasks stay with the people who look after them.'],
  },
  {
    version: 'v4.118.0',
    date: '2026-11-22',
    title: 'Approve people before they show in Members',
    items: ['A profile an admin added for someone, such as a guest with a stay, can wait for approval. Until then the person is left out of Members, matches, search and the people counts. Their bookings stay in the calendar.', 'Admin › Permissions shows who is waiting, with an Approve button. Only admins approve. Nothing changes for people who signed up themselves.'],
  },
  {
    version: 'v4.117.0',
    date: '2026-11-22',
    title: 'The bell opens',
    items: ['The bell in the top bar opens a card. Needs you: votes you haven’t cast, your tasks that are late or due within 3 days, offers of help on projects you lead, and, for leads, join applications and booking requests. The number on the bell counts these.', 'Activity: the last week’s news for you: proposals you voted on that were approved, answers to your offers of help, meeting notes from your circles, and events you’re going to in the next 2 days. Each item opens its page.'],
  },
  {
    version: 'v4.116.0',
    date: '2026-11-22',
    title: 'Photos first in Amenities & tools',
    items: ['Cards with a real photo come first. A card whose picture is a drawing standing in for a photo, or that has no picture, goes to the end. Uploading a photo moves it back up.'],
  },
  {
    version: 'v4.115.0',
    date: '2026-11-22',
    title: 'Lines you can see again',
    items: ['Cards, lists and the lines between rows have a visible edge again, so content no longer runs together on the light page.'],
  },
  {
    version: 'v4.114.0',
    date: '2026-11-21',
    title: 'One list of everything to decide',
    items: ['“To decide” in Operations, and the action items on a meeting’s page, are now one list. Each task shows its fields, the assistant line, the project manager’s suggestions about it, and a Draft pill: slide right to approve, left to decline.', 'Later sets a task aside on the new Ideas for later list, off the board until you bring it back. What you decide stays in the list until you reload the page.'],
  },
  {
    version: 'v4.113.0',
    date: '2026-11-21',
    title: 'Everything shared is under Spaces',
    items: ['Amenities & tools now also lists the places from the Map that you don’t book, such as the shared restrooms, the waterfalls and the gardens. Their cards open the place on the Map.'],
  },
  {
    version: 'v4.112.1',
    date: '2026-11-21',
    title: 'Room buttons show just the number',
    items: ['On a grouped card whose title already names the things, like “Private Rooms 1–9”, the buttons show only the number.'],
  },
  {
    version: 'v4.112.0',
    date: '2026-11-21',
    title: 'Bookings calendar: scroll sideways through the dates',
    items: ['In Admin › Bookings, the calendar of who stays where is one long strip of days: scroll sideways to see earlier and later dates, up to the last booking. The room names stay in place and a guest’s name stays in view on a long stay.', 'Earlier, Later and Today still move it a week at a time, and the first of each month shows the month’s name.', 'Weekends are now shaded on the right days in rows that have a stay.'],
  },
  {
    version: 'v4.111.0',
    date: '2026-11-21',
    title: 'Community and core database changes stay apart',
    items: ['Behind the scenes: a community’s own database changes now use their own numbers, so they can never hide a MyCoNet update. Every deploy checks it.'],
  },
  {
    version: 'v4.110.0',
    date: '2026-11-21',
    title: 'Several photos for a room, a space or a place',
    items: ['A room, tool or space, and a place on the Map, can have more photos after the main one. Open it and swipe through them, or use the arrows.'],
  },
  {
    version: 'v4.108.0',
    date: '2026-11-21',
    title: 'Subcircles have their own page',
    items: ['Each subcircle has its own page, like a circle’s, with its people, tasks and meeting notes. A breadcrumb at the top shows the way back: Circles › the circle › the subcircle.', 'Leads can set a meeting’s subcircle on the meeting’s page, and the meeting then shows on that subcircle’s page.'],
  },
  {
    version: 'v4.107.0',
    date: '2026-11-21',
    title: 'A meeting’s page has the project manager too',
    items: ['A meeting’s page shows the project manager’s suggestions about its action items, with the same buttons as on the board.', 'The project manager panel in Operations now also lists every meeting’s drafts waiting to be confirmed, by meeting, with the same rows and controls as the meeting’s page.', 'Under a task’s fields there’s “✦ What should the assistant do?”. Type it, like “give it to Ana, high priority, due Friday”, and the assistant changes it right there. The changed fields are marked, and you keep it or undo it.'],
  },
  {
    version: 'v4.106.0',
    date: '2026-11-21',
    title: 'Project manager: tasks you can edit at a glance',
    items: ['In the project manager panel, each suggestion now shows its tasks’ fields straight away for circle leads and admins, so you can change them before you accept or dismiss it.'],
  },
  {
    version: 'v4.105.0',
    date: '2026-11-21',
    title: 'Change a task right where you review it',
    items: ['In the project manager panel and in a meeting’s action items, circle leads and admins can change a task’s circle, subcircle, task, person, priority, due date and status right there.', 'Each change saves straight away, and a draft you change is confirmed.'],
  },
  {
    version: 'v4.104.0',
    date: '2026-11-21',
    title: 'Subcircles, one click away',
    items: ['On the Circles page, every circle’s card shows how many subcircles it has.', 'Click the count to see them, then pick one to go straight to it. Circle leads and admins can add a subcircle from there too.'],
  },
  {
    version: 'v4.103.0',
    date: '2026-11-21',
    title: 'Merged tasks are deleted, not paused',
    items: ['When the assistant merges two tasks, everything moves into the one you keep, and the other is deleted. It no longer sits in Paused. Undo brings it back.'],
  },
  {
    version: 'v4.102.0',
    date: '2026-11-21',
    title: 'The space: amenities and the map behind one menu item',
    items: ['The menu has one item, “The space”, instead of “Amenities & tools” and “Map”. Both pages have a switch under the heading to go from one to the other.'],
  },
  {
    version: 'v4.101.0',
    date: '2026-11-21',
    title: 'Home follows the menu',
    items: ['Home shows the pages in the menu’s own two groups, Community and then Working together, with the same names and icons.', 'Members and Calendar come first and large, with faces and the next events. Operations and Governance show the projects under way and the open proposals. The other pages are small rows.', 'Everything is one quiet colour. “Happening now” moved into the Calendar and Governance tiles.'],
  },
  {
    version: 'v4.100.0',
    date: '2026-11-21',
    title: 'Meeting names without the date',
    items: ['A meeting’s name no longer repeats its date; the date is shown beside it.', 'The assistant is stricter about tasks from meetings: only work someone agreed to do, still to be done, and not on the board yet.'],
  },
  {
    version: 'v4.99.0',
    date: '2026-11-21',
    title: 'A clearer menu: no more look-alike arrows',
    items: ['In the new look, the button that makes the menu slim or opens it again is now a sidebar icon. Open, it sits top right; slim, it sits at the bottom. Your next step in the slim menu is a green flag. Before, two arrows sat one above the other and did different things.', 'In the slim menu, a page’s name shows beside its icon as soon as you point at it. The slim menu scrolls when the window is short instead of squeezing its buttons, and it no longer opens wide for a moment each time a page loads.', 'On a phone, the menu closes with Escape and when you go back a page.'],
  },
  {
    version: 'v4.98.0',
    date: '2026-11-21',
    title: 'Amenities & tools as a gallery',
    items: ['Every card leads with a large photo, with what’s free right on it.', 'Numbered things of one kind are one card: Dorm 1 with its 10 beds, Rooms 1–9. Pick a bed or room on the card to see it and book it.'],
  },
  {
    version: 'v4.97.0',
    date: '2026-11-21',
    title: 'One icon set, kept that way',
    items: ['Behind the scenes: a check now stops emoji and other icon sets from coming back onto screens, so the portal keeps one set of line icons, with coloured seals only for circles.'],
  },
  {
    version: 'v4.96.0',
    date: '2026-11-21',
    title: 'One icon set everywhere',
    items: ['The last emoji on screens are now the same line icons as the rest of the portal: in the Blueprint editor, the older Home, Governance and Bookings screens, the account menu and the landing page.', 'Small icons inside a line of text (the pin before a place name) now sit in the line instead of above it.', 'Why two members match is written in words only, without emoji.'],
  },
  {
    version: 'v4.95.0',
    date: '2026-11-21',
    title: 'Choose a circle’s seal',
    items: ['Admins can now choose the drawing on a circle’s seal: in About › setup › Circles › Edit, and in the circle’s Edit window on the Circles page. Pick one of the stamps, or keep the circle’s first letter.', 'A new circle gets a fitting seal from its name (a pot for Kitchen, a wheat ear for Farming); you can change it any time.'],
  },
  {
    version: 'v4.93.0',
    date: '2026-11-21',
    title: 'Circle seals you can tell from the menu icons',
    items: ['In the v4 look the drawing on each circle’s seal is now a solid cream stamp (a pot, a flame, a wheat ear) instead of a thin line, so a circle’s seal never looks like one of the menu icons.', 'The Design page (/design) shows every icon and every circle seal at each size, with its name.'],
  },
  {
    version: 'v4.88.0',
    date: '2026-11-21',
    title: 'Notes between teammates reach you',
    items: ['When a teammate or their assistant leaves a note in the community’s handoff folder, the next coding assistant to open the project tells you about it in its first reply, before anything else.'],
  },
  {
    version: 'v4.87.0',
    date: '2026-11-21',
    title: 'A tidier circle page',
    items: ['A circle’s Overview shows its tasks and what’s coming up side by side, with its purpose and subcircles below, instead of a half-empty column.', 'Manuals & guides says what they are (the notes the circle keeps in the second brain), groups them by topic and gives them readable names; a topic’s README shows as its introduction.'],
  },
  {
    version: 'v4.84.0',
    date: '2026-11-21',
    title: 'Sort drafts right in the list',
    items: ['In Operations › Tasks you can change a task’s status, circle, subcircle and the task it’s part of right in the list. Changing a draft confirms it.', '“✦ Tell the assistant” on each row asks the assistant to do something with that task.', 'Drafts you change or confirm stay in the drafts list with their new values until you reload the page.'],
  },
  {
    version: 'v4.83.0',
    date: '2026-11-21',
    title: 'About reads as chapters',
    items: ['About is easier to read through: each chapter keeps its heading, a short intro and a photo of the place in view while you read its topics, and each topic opens to the whole answer. A day here is a timeline.', 'The tiles under the photo each show a figure and what it means: the size of the land, how many people, places to sleep, the climate, the year it began, and off-grid power and water. Click one to read the whole answer.', 'The photo at the top fits the screen better, and the name and the line under it stay readable without covering the place.'],
  },
  {
    version: 'v4.82.0',
    date: '2026-11-21',
    title: 'A calmer page colour',
    items: ['In the v4 look the page behind the cards is half as blue, and the thin lines between things are a soft grey instead of blue. Cobalt stays for the drawings, so they stand out more.'],
  },
  {
    version: 'v4.81.0',
    date: '2026-11-21',
    title: 'Circle seals',
    items: ['In the v4 look each circle has a seal: its colour as a hand-drawn round with a small drawing in a cream line (a wheat stalk for farming, a pot for the kitchen). It shows on the circle cards, in the Circles filter, on board cards, on a task’s page and in the calendar.', 'Circles are now the only coloured icons, so a coloured seal always means a circle. Circle names no longer carry an emoji. A circle without a drawing shows its first letter.'],
  },
  {
    version: 'v4.80.0',
    date: '2026-11-21',
    title: 'A calm Home that tells you where you are',
    items: ['In the new look, Home is short and everyone lands there again. It welcomes you with a photo and says in one line what the community is, then shows Start here: three steps for your way in, with what you’ve already done ticked.', 'Below are About the community, in its own words, and Your portal: what MyCoNet is, how to ask it anything and where every page is. Then what we do here as tiles with live numbers, and what’s happening this week.', 'The logo takes you to Home; My dashboard is in the menu. The long tour of every page is still there, linked at the bottom.'],
  },
  {
    version: 'v4.79.1',
    date: '2026-11-21',
    title: 'A bigger Draft pill to slide',
    items: ['The Draft pill on a task the agent drafted is bigger, so it’s easier to grab and slide on a phone or with a mouse. Slide it right to approve, left to decline, as before.'],
  },
  {
    version: 'v4.79.0',
    date: '2026-11-20',
    title: 'Open a suggestion’s task, and accepting confirms a draft',
    items: ['In the project manager panel, click a task’s name to open its card. You can edit it there, and saving confirms a draft.', 'When you accept a suggestion, such as “Give it to…”, its draft tasks are confirmed and stop showing as drafts. Undo makes them drafts again.'],
  },
  {
    version: 'v4.78.0',
    date: '2026-11-21',
    title: 'The v4 look on every screen',
    items: ['In the v4 look, the logo and signing in take you to your dashboard: the older home page stays for communities that haven’t turned v4 on.', 'Every remaining page and pop-up gets the v4 look: quiet labels above the title, the light heading, borderless cards, pill buttons and the soft veil behind pop-ups. That includes Changelog, Change password, Applications, Questions, the agreement form, New task and Upload a recording.', 'Emoji and the second icon set are gone from the screens: places, links, locks, warnings and ticks use the same line icons as the menu, sized to the text.'],
  },
  {
    version: 'v4.77.0',
    date: '2026-11-20',
    title: 'See where a project manager suggestion comes from',
    items: ['Every suggestion in the project manager panel has “Where this comes from”. For each task it’s about, you see the meeting it came from with its date, what was said, who said it and who was there. A task added by hand shows who added it and when.', 'You also see the task’s status, project, person, due date and notes, and when the project manager last looked at the board.'],
  },
  {
    version: 'v4.76.0',
    date: '2026-11-20',
    title: 'Rooms, beds and tools have their own photos',
    items: ['Each room, bed, tool or space can have a photo of its own. Admins add it when they edit the item. It shows on the card and when you open it.', 'Without one, it shows the photo of the place it’s in. In the list each picture shows once, so beds that share a photo don’t repeat it.'],
  },
  {
    version: 'v4.75.1',
    date: '2026-11-20',
    title: 'A place’s photo shows once',
    items: ['In Amenities & tools, a place’s photo shows on its first card only, so the 20 dorm beds don’t repeat the same picture. Each item’s window still shows it.'],
  },
  {
    version: 'v4.75.0',
    date: '2026-11-20',
    title: 'One map, and photos on rooms and tools',
    items: ['Amenities & tools is a list again, with a “See the map” button: the Map page is the one map of the land.', 'Each room, tool or space shows the photo of the place it sits in, on its card and when you open it, with a link to that place on the map.'],
  },
  {
    version: 'v4.74.0',
    date: '2026-11-20',
    title: 'The assistant reads the second brain',
    items: ['Where a community turns it on, Ask answers from its second brain too — meeting notes and circle boards for members, and the hand-written notes for leads and admins — and Do uses them to understand what you ask.'],
  },
  {
    version: 'v4.73.0',
    date: '2026-11-20',
    title: 'Community-wide meetings in “My circles”',
    items: ['A meeting that spans several circles — like a morning sync — now shows in “My circles” as well as “All”, so it no longer looks missing.'],
  },
  {
    version: 'v4.72.0',
    date: '2026-11-20',
    title: 'About: a calm overview with a sticky heading',
    items: ['The facts under the About photo are a quick overview; tap one to jump to its whole answer in the right chapter.', 'The chapter bar stays at the top as you scroll and shows where you are; the chapters follow the questions a visitor asks.', 'Editing the Blueprint looks like the rest of MyCoNet.'],
  },
  {
    version: 'v4.71.0',
    date: '2026-11-20',
    title: 'Reviewing a meeting, step by step',
    items: ['Leads see a “Review this meeting” box at the top of a meeting: choose the circle, put the tasks on the board, email the notes, and see where the notes were saved. Done steps are ticked; the green button is always the next thing to do.', 'Meetings no longer show a day early.'],
  },
  {
    version: 'v4.70.1',
    date: '2026-11-20',
    title: 'The community’s mark beside its name',
    items: ['The menu shows a small mark (for Protopia, its spiral) with the community’s name and “on MyCoNet” beside it.'],
  },
  {
    version: 'v4.70.0',
    date: '2026-11-20',
    title: 'A map of the land',
    items: ['New Map page: the picture of the land with a pin for every place, the houses, shared spaces, gardens, water, forest and meeting spots. Tap a pin for its photo, a short description, who looks after it and what you can book there. Filter by kind; works with two fingers on a phone.', 'Admins and circle leads put places on the map and add photos with “Edit places”.'],
  },
  {
    version: 'v4.69.0',
    date: '2026-11-20',
    title: 'All of Members in the new look',
    items: ['Matches, My offers, My requests, Discover and Edit profile now look like the rest of the portal. My profile opens your own profile page.'],
  },
  {
    version: 'v4.68.2',
    date: '2026-11-20',
    title: 'Your community’s logo in the menu',
    items: ['The menu shows the community’s logo, set in the Blueprint, instead of a letter.'],
  },
  {
    version: 'v4.68.1',
    date: '2026-11-20',
    title: 'Members takes less room',
    items: ['Your best matches on Members are short rows, and “Lately” is now “Members activity”. Your profile no longer lists your circles twice.'],
  },
  {
    version: 'v4.68.0',
    date: '2026-11-20',
    title: 'One way to filter by circle',
    items: ['Members, Operations, Meetings and the Calendar filter by circle the same way: a “Circles” button opens every circle with a search, you pick one or several, and the chosen ones show as pills you can remove. On phones the list slides up from the bottom, and nothing scrolls sideways any more.'],
  },
  {
    version: 'v4.67.1',
    date: '2026-11-20',
    title: 'Fixes: Operations and requests',
    items: ['Operations opens even when a community hasn’t set every server key yet.', 'What people are looking for shows again on Home and Members.'],
  },
  {
    version: 'v4.67.0',
    date: '2026-11-20',
    title: 'Members: your matches first',
    items: ['Members opens with your best matches, your profile, your offers and requests and what’s new. Below, everyone as same-size cards with your match %, one clear search and circle filters.'],
  },
  {
    version: 'v4.66.0',
    date: '2026-11-20',
    title: 'Who edits the Blueprint',
    items: ['A community can choose that only admins edit its Blueprint. Others keep circle leads and admins as editors.'],
  },
  {
    version: 'v4.65.0',
    date: '2026-11-20',
    title: 'The assistant changes events',
    items: ['Ask the assistant to move an event, change its time or date, or update its notes, place or link: "move tonight’s dinner to 7", or "add to this event: bring a dish" with the event open. It shows the change first, follows the Calendar’s rules, updates Google Calendar too, and can be undone.'],
  },
  {
    version: 'v4.64.0',
    date: '2026-11-20',
    title: 'About shows the whole Blueprint',
    items: ['With the new look on, About shows every Blueprint answer: day-to-day life on the land, how we meet and talk, money and leaving. The facts at the top have their label on top and open to the whole answer.'],
  },
  {
    version: 'v4.63.0',
    date: '2026-11-20',
    title: 'Circles at a glance',
    items: ['With the new look on, each circle card shows its purpose, lead, members with their photos, open tasks and meetings. A circle opens in tabs: Overview, Manuals & guides, People, Subcircles, Tasks and Meetings.'],
  },
  {
    version: 'v4.62.0',
    date: '2026-11-20',
    title: 'The Task board',
    items: ['Operations is now the Task board. With the new look on, it opens with one clear summary line, each task card shows how far along its subtasks are and who is on it, and late tasks and drafts are one tap away. On a phone the board scrolls one column at a time.'],
  },
  {
    version: 'v4.61.0',
    date: '2026-11-20',
    title: 'Subcircles, tasks and subtasks',
    items: ['Teams are now called subcircles, and projects are tasks with subtasks. Only the words changed: everything you made is still there.'],
  },
  {
    version: 'v4.60.0',
    date: '2026-11-20',
    title: 'Meetings clear at a glance',
    items: ['With the new look on, each meeting shows its date in a box and its circle by name, not only by colour. Meetings are grouped by week, titles lose the repeated date, and the summary is one clean line.'],
  },
  {
    version: 'v4.59.0',
    date: '2026-11-20',
    title: 'Clearer actions, more calendar',
    items: ['With the new look on, the main action on a page is green and the tabs are softer. The calendar opens on the week at the morning, with tasks off until you want them, and + Add event stands out.'],
  },
  {
    version: 'v4.58.0',
    date: '2026-11-20',
    title: 'The new look on phones',
    items: [
      'With the new look on, project boards scroll sideways on a phone, one column at a time, instead of one very long page.',
      'Buttons and links that read off-centre on a phone are centred, and cards that squeezed their text now stack.',
      'Tapping a field on an iPhone no longer zooms the page, and pages load a little lighter (fewer fonts, member photos load as you scroll).',
    ],
  },
  {
    version: 'v4.57.0',
    date: '2026-11-20',
    title: 'Nothing lost in the new look',
    items: ['Meetings show who was there, proposals show how close they are to approval and who proposed them, overdue projects say so, and team roles show on Circles again.'],
  },
  {
    version: 'v4.56.0',
    date: '2026-11-20',
    title: 'The calendar opens on the week',
    items: [
      'The calendar opens on the whole week with its time slots.',
      'The list shows what’s coming up; what’s already over today stays there, greyed out.',
    ],
  },
  {
    version: 'v4.55.0',
    date: '2026-11-20',
    title: 'Profiles, joining and projects, as designed',
    items: [
      'With the new look on, a profile shows the person large, with their circles beside it.',
      'Applying to join is one card with your step and what comes next.',
      'A project opens with a banner in its circle’s colour and a clear way to offer help.',
    ],
  },
  {
    version: 'v4.54.0',
    date: '2026-11-20',
    title: 'Meetings, decisions and agreements, as designed',
    items: [
      'With the new look on, each meeting shows its summary, its action items and its files side by side.',
      'Governance shows each proposal as a card with its four checks, and a page where you vote and discuss.',
      'Agreements lists yours as simple rows: what you give, what you’d like back, and where it stands.',
    ],
  },
  {
    version: 'v4.53.0',
    date: '2026-11-20',
    title: 'Circles and the calendar, as designed',
    items: [
      'With the new look on, Circles shows a card per circle, and each opens its own page with its members, teams, projects and who’s asking to join. Members can ask to join from there.',
      'The calendar opens on a list of what’s coming, with a date box and a one-tap RSVP for each event, and a small month beside it.',
    ],
  },
  {
    version: 'v4.52.0',
    date: '2026-11-20',
    title: 'About, as designed',
    items: ['With the new look on, About shows the community as designed: the big photo and name, short facts, and chapters from our story to where we’re going, with the map of the land and the Blueprint’s progress.'],
  },
  {
    version: 'v4.51.0',
    date: '2026-11-20',
    title: 'The new look, all the way in',
    items: ['With the new look on, the cards, tabs, buttons, labels and fields inside Agreements, Meetings, Governance, Join, Achievements, the Members pages and the pop-ups match the rest of the app.'],
  },
  {
    version: 'v4.50.0',
    date: '2026-11-20',
    title: 'The rest of the way in',
    items: ['With the new look on, Join, Achievements, the sign-in page and the landing page match the rest of the app.'],
  },
  {
    version: 'v4.49.0',
    date: '2026-11-20',
    title: 'Operations, the new way',
    items: ['With the new look on, Operations, its board and project pages match the rest of the app.', 'On a phone, the top bar shows a menu button and the page you’re on.'],
  },
  {
    version: 'v4.48.0',
    date: '2026-11-20',
    title: 'The menu, as designed',
    items: ['With the new look on, the menu runs the full height with your community’s mark on top and you at the foot. The arrow makes it a slim row of icons instead of hiding it.'],
  },
  {
    version: 'v4.47.0',
    date: '2026-11-20',
    title: 'More pages in the new look',
    items: ['With the new look on, Circles, Agreements, Meetings and Governance get the new page headers, and Circles gets soft cards.'],
  },
  {
    version: 'v4.46.0',
    date: '2026-11-20',
    title: 'Calendar, the new way',
    items: ['With the new look on, the Calendar’s header, filters, toolbar and event lists match the rest of the app. Everything works as before.'],
  },
  {
    version: 'v4.45.0',
    date: '2026-11-20',
    title: 'Members, the new way',
    items: [
      'With the new look on, Members shows everyone as cards with their circles, offers and what they’re looking for. Filter by circle or search.',
      'The Members pages share one row of tabs instead of a second side menu.',
    ],
  },
  {
    version: 'v4.44.0',
    date: '2026-11-20',
    title: 'Explore the map',
    items: [
      'Zoom into the Amenities map and move around it. Tap a pin to see what it is, whether it’s free, and book it.',
      'The list beside the map shows each pin when you point at a name, and takes you there when you click it.',
    ],
  },
  {
    version: 'v4.43.1',
    date: '2026-11-20',
    title: 'A fix for the map',
    items: ['A safety check on the map pins now holds in every case. Nothing changes on screen.'],
  },
  {
    version: 'v4.43.0',
    date: '2026-11-20',
    title: 'A map of the amenities',
    items: [
      'With the new look on, Amenities & tools shows a map of the land with a pin for each room, tool and space. Tap a pin to see it and book it.',
      'Admins upload the picture of the land in Admin › Bookings › Map; admins and circle leads put their rooms, tools and spaces on it.',
    ],
  },
  {
    version: 'v4.42.1',
    date: '2026-11-20',
    title: 'Booking in the new look',
    items: [
      'With the new look on, the booking pop-up and the form to add or edit a room, tool or space match the rest of the app. Booking works as before.',
    ],
  },
  {
    version: 'v4.42.0',
    date: '2026-11-20',
    title: 'The new menu, with the new look',
    items: [
      'For communities that use the new look: your next step on top of the menu, then You, Community, Working together and Admin. Plain names, one icon each, and a count of your open tasks beside My dashboard.',
      'Newcomers see where they are (Explorer, Joining member, Member) inside the next step, a line under each group, and why a locked page is locked.',
      'Accommodation and Resources become one page, Amenities & tools, that explorers can look around. Booking opens when you’re a joining member.',
      'Admin has Applications, Bookings and Permissions. Circle leads see Permissions without changing it.',
      'On a phone, a bar at the bottom with Dashboard, Operations (About for newcomers), Calendar, Members and Menu, each with its name.',
      'About {community} tells the Blueprint as a page to read: the photo, short facts and chapters (why we’re here, how we live, how we decide, joining…), with the whole plan still one click away.',
      'Amenities & tools and Admin › Bookings in the new look, and a calendar in Admin › Bookings that shows who stays where, day by day.',
      'Permissions lists each person’s role and circles, explains what each role can do, and gathers the settings only admins change.',
    ],
  },
  {
    version: 'v4.41.0',
    date: '2026-11-19',
    title: 'Building blocks and a new My dashboard',
    items: [
      'Shared buttons, status labels, filters, cards, lists, page headers, the next-step box, empty states and one hand-drawn icon set, so every page can move to the new look the same way. See them all at /design.',
      'With the new look on, My dashboard is redesigned: one next step on top, your tasks with filters, your project, the next event, open proposals and your circles.',
      'With the new look on, pop-ups get a light blurred backdrop and open from the bottom on phones.',
    ],
  },
  {
    version: 'v4.40.0',
    date: '2026-11-19',
    title: 'One vocabulary',
    items: [
      'The same words everywhere, from the new word list (LEXICON.md): tasks, To do, Requests, Members, Achievements, Agreements, and the assistant.',
      'Every module’s address matches its name: /operations, /members, /calendar, /circles, /accommodation, /resources, /achievements. Old links still work.',
      'A points log for agreements and awards, behind a switch that is off by default.',
    ],
  },
  {
    version: 'v4.39.0',
    date: '2026-11-19',
    title: 'A new look you can switch on',
    items: [
      'A community can turn on the redesigned look (“v4”): a pale blue page with white cards, Inter type, light capital labels, black main buttons and pastel colours that show status. Nothing changes for communities that don’t turn it on.',
    ],
  },
  {
    version: 'v4.38.4',
    date: '2026-11-19',
    title: 'Clearer suggestions',
    items: [
      'Each project manager suggestion now says in plain words what will happen, and its button names the action (for example “Give it to Sonia” or “Merge them”).',
    ],
  },
  {
    version: 'v4.38.3',
    date: '2026-11-19',
    title: 'Choose where a suggestion goes',
    items: [
      'On the project manager’s suggestions, “Put it in…” lets you make the new project in another circle or team, or add its tasks to an existing project. It tells you first when the tasks will move into another project.',
    ],
  },
  {
    version: 'v4.38.2',
    date: '2026-11-19',
    title: 'Click a module again to refresh it',
    items: [
      'Clicking the module you’re already on in the side menu reloads it with the latest information.',
    ],
  },
  {
    version: 'v4.38.1',
    date: '2026-11-19',
    title: 'Leads are members',
    items: [
      'A circle’s leads are now members of that circle automatically. If someone stops leading a circle, they stay a member.',
    ],
  },
  {
    version: 'v4.38.0',
    date: '2026-11-19',
    title: 'All tasks on the board',
    items: [
      'The board has a Projects | All tasks switch. All tasks shows every task as a card, including the ones inside projects, each tagged with its project. Projects shows the projects and the tasks with no project yet.',
    ],
  },
  {
    version: 'v4.37.0',
    date: '2026-11-19',
    title: 'Projects and teams',
    items: [
      'A project can belong to one of its circle’s teams, or to the whole circle. Pick it when you create the project or in its settings; it shows on the board and on the Circles page.',
      'In Operations › Circles, open a circle to see its projects, grouped by team.',
    ],
  },
  {
    version: 'v4.36.1',
    date: '2026-11-19',
    title: 'Accepted suggestions stay',
    items: [
      'After you accept a project manager suggestion, it stays on the panel as accepted, with a link to open the project it went into, until you reload the page.',
    ],
  },
  {
    version: 'v4.36.0',
    date: '2026-11-19',
    title: 'Talk to the agent from any page',
    items: [
      'The agent is now a small ✦ dot on every page. It sees what you’re looking at, so you can say “give this task to Sonia” or “move these into the cacao project”, and you confirm each change.',
      'On the project manager’s suggestions, “Tell the agent…” lets you say what should happen instead. The agent does it, and the project manager learns from it.',
    ],
  },
  {
    version: 'v4.35.0',
    date: '2026-11-18',
    title: 'Circle members',
    items: [
      'Circle leads and admins add members with “+ Add member” on the Circles page and in Ops › Circles; admins can also set them in Admin › Users.',
      'On your own profile, “My circles” shows the circles you’re in and lets you ask to join another. Its leads approve on the Circles page.',
    ],
  },
  {
    version: 'v4.34.0',
    date: '2026-11-18',
    title: 'Tasks without a project',
    items: [
      'A task doesn’t need a project any more: it sits on the main board with its circle. The hidden “chores” projects are gone, and their tasks are on the board.',
      'A task’s pop-up opens right on the board. It shows which project the task is in, and you can move it to another project, take it out of one, or give it to one of its circle’s teams.',
    ],
  },
  {
    version: 'v4.33.6',
    date: '2026-11-18',
    title: 'Paused projects on the board',
    items: [
      'The main board has a Paused column: drag a project there to pause it, or back out to restart it.',
    ],
  },
  {
    version: 'v4.33.5',
    date: '2026-11-18',
    title: 'Back to the board after a task',
    items: [
      'Closing a circle’s loose task takes you back to where you opened it, such as the main board, instead of a “chores” page.',
    ],
  },
  {
    version: 'v4.33.4',
    date: '2026-11-18',
    title: 'The task pop-up fits your screen',
    items: [
      'A task’s pop-up no longer runs off the screen on a computer or a phone: its fields scroll, and the Save and Delete buttons stay in view.',
    ],
  },
  {
    version: 'v4.33.3',
    date: '2026-11-18',
    title: 'Easier-to-read meeting summaries',
    items: [
      'A meeting’s summary shows each topic as its own card with a heading, instead of raw text.',
    ],
  },
  {
    version: 'v4.33.2',
    date: '2026-11-18',
    title: 'Confirm drafts from the meeting page',
    items: [
      'On a meeting’s page, leads can slide a task’s Draft pill right to approve it or left to decline it, as on the board.',
    ],
  },
  {
    version: 'v4.33.1',
    date: '2026-11-18',
    title: 'A tidier operations page',
    items: [
      'The project manager’s panel on the board starts collapsed: press Show to see its suggestions. The Project manager button on a circle page still opens it.',
    ],
  },
  {
    version: 'v4.33.0',
    date: '2026-11-18',
    title: 'Slide a draft to approve or decline it',
    items: [
      'Leads can slide a task’s Draft pill right to approve it or left to decline it, on the board, the task list and the project page. A declined task can be brought back with Undo for a few seconds.',
      'A task you decline or delete doesn’t come back when its meeting is processed again.',
      'Signing up with an address that already has an account now says so, with links to sign in or reset your password. If the confirmation email doesn’t arrive, you can have it sent again.',
    ],
  },
  {
    version: 'v4.32.1',
    date: '2026-11-18',
    title: 'The meeting agent gets the time it needs',
    items: [
      'A new meeting is read by the agent within about 2 minutes, with enough time for long meetings. Before, a long meeting could run out of time and wait for a lead.',
      'If the AI still can’t read a meeting, the agent tries again by itself, up to 3 times. A lead can also choose its circle meanwhile.',
      'The meetings list shows “Agent reading soon” for a meeting that has just come in.',
    ],
  },
  {
    version: 'v4.32.0',
    date: '2026-11-18',
    title: 'Task priority, and names without an account',
    items: [
      'Each task has a priority: None, Low, Med or High, set with a slider in its pop-up and shown on the board.',
      'In a task’s pop-up, Assigned to has “Type a name…” for someone who isn’t on MyCoNet yet. It’s just a name on the task: no account or invite is made.',
      'Once they join, pick their account and the name goes away. Tasks from meetings use the same name tag instead of “(for …)” in the title.',
    ],
  },
  {
    version: 'v4.31.0',
    date: '2026-11-18',
    title: 'More in the task pop-up',
    items: [
      'A task’s pop-up now has its status, who it’s assigned to, and notes. Saving a draft from a meeting still confirms it.',
      'The person a task is assigned to can update its status and notes themselves.',
    ],
  },
  {
    version: 'v4.30.0',
    date: '2026-11-17',
    title: 'Every circle has its space in the second brain',
    items: [
      'Each circle has a folder in the second brain with its index (purpose, leads, projects, recent meetings, what’s in the folder) and its board status, kept up to date by MyCoNet.',
      'A new circle gets its folder automatically within minutes; a renamed or retired one is updated. Notes people write in a circle’s README are left as they are.',
    ],
  },
  {
    version: 'v4.29.0',
    date: '2026-11-17',
    title: 'The agent can do what you can do',
    items: [
      'Ask / Do now reaches beyond the board: roles and circle leadership, circles, the org chart (who’s in which circle or team), projects and tasks.',
      'Those changes are made with your own permissions, so the agent can do exactly what you could do yourself, and nothing more. You confirm each one, and each can be undone.',
    ],
  },
  {
    version: 'v4.28.0',
    date: '2026-11-17',
    title: 'Ask the agent to create a circle',
    items: [
      'Admins and circle leads can ask the agent (Do tab) to create a new circle, e.g. “add an Incubator circle for new ventures until they stand on their own”. Undo retires it.',
    ],
  },
  {
    version: 'v4.27.0',
    date: '2026-11-17',
    title: 'Add a circle from the circle pages',
    items: [
      'Admins can add a circle straight from Operations › Circles and the Circles chart: a name, a one-line purpose and an emoji.',
    ],
  },
  {
    version: 'v4.26.0',
    date: '2026-11-17',
    title: 'Ask / Do: tell the agent what to change',
    items: [
      'Signed in, the assistant has a Do tab: say what to change on the board (merge or rename projects, move tasks, give a task to someone, set dates, confirm drafts).',
      'The agent shows exactly what it will do first; you confirm, it acts with your own rights, and every change can be undone.',
    ],
  },
  {
    version: 'v4.25.0',
    date: '2026-11-17',
    title: 'A project manager for every circle',
    items: [
      'When a meeting adds tasks, the MyCoNet agent reviews the circle’s whole board: it merges its own duplicate drafts and files tasks into projects when it’s sure (each can be undone).',
      'It suggests new projects, merges, moves and who could take a task; circle leads accept or dismiss them in the 🧭 Project manager panel on the board, reached from each circle’s page.',
      'Each circle’s board status is kept in the second brain.',
    ],
  },
  {
    version: 'v4.24.3',
    date: '2026-11-17',
    title: 'Meeting tasks join a project only when it’s clear',
    items: [
      'A meeting task goes into an existing project only when the agent is very sure it belongs there (it says why); everything else stays on the main board with its circle.',
    ],
  },
  {
    version: 'v4.24.2',
    date: '2026-11-17',
    title: 'No more “(for Unassigned)”',
    items: [
      'Meeting tasks no longer get “(for Unassigned)” or “(for Kitchen Circle)” in their title: those are Fireflies headings, not people.',
    ],
  },
  {
    version: 'v4.24.1',
    date: '2026-11-17',
    title: 'Meeting tasks always on the main board',
    items: [
      'Tasks from a meeting now always go on the main board, tagged with their circle, never inside a project as subtasks.',
    ],
  },
  {
    version: 'v4.24.0',
    date: '2026-11-17',
    title: 'Circle tasks on the main board',
    items: [
      'A circle’s one-off tasks (from meetings or + Task) are now cards on the main board, tagged with their circle, instead of sitting inside a “Chores” card.',
    ],
  },
  {
    version: 'v4.23.1',
    date: '2026-11-17',
    title: 'Long meetings finish',
    items: [
      'Meetings with many tasks no longer stop before their second-brain note is written.',
    ],
  },
  {
    version: 'v4.23.0',
    date: '2026-11-17',
    title: 'Meetings named by date and content, all of it in the second brain',
    items: [
      'Meetings are named like “17.11.2026 Kitchen lead handover”: the date, then a name from the title people gave and what was discussed.',
      'Each meeting goes to the second brain in full: summary, Fireflies’ notes, bullet points, outline, topics, keywords, tasks, and the transcript in its own file.',
      'Meetings that came in but weren’t finished are completed automatically every few minutes.',
    ],
  },
  {
    version: 'v4.22.1',
    date: '2026-11-17',
    title: 'Only this community’s meetings',
    items: [
      'Fireflies’ “summary ready” calls only update meetings that are already in MyCoNet. Other calls recorded on the same Fireflies account are ignored.',
    ],
  },
  {
    version: 'v4.22.0',
    date: '2026-11-17',
    title: 'Meeting documents in tabs',
    items: [
      'At the bottom of a meeting page, a tab for each document: Fireflies’ notes, outline, bullet points, topics and keywords, the second-brain note and the transcript.',
    ],
  },
  {
    version: 'v4.21.2',
    date: '2026-11-17',
    title: 'Meeting summaries arrive when Fireflies has them',
    items: [
      'Fireflies writes a meeting’s summary and action items a few minutes after the transcript. MyCoNet now hears when they’re ready, fetches them and lets the agent read the meeting again, without adding tasks twice.',
    ],
  },
  {
    version: 'v4.21.1',
    date: '2026-11-17',
    title: 'Fixes after a review',
    items: [
      'Setting the circle on a meeting the agent skipped now puts its tasks on the board.',
      'Removing a meeting’s circle also makes it visible to everyone again (no more Circle only without a circle).',
      'Task and project dates no longer show a day early on the home page, the board’s At risk count and project deadlines.',
    ],
  },
  {
    version: 'v4.21.0',
    date: '2026-11-17',
    title: 'Meetings turn into tasks on the board',
    items: [
      'Meetings recorded in Fireflies turn into tasks by themselves: the agent reads the whole meeting, works out which circle it’s about (or that it’s community-wide), and puts each task on the board as a draft in the right circle and project, with who and by when. It skips what’s already on the board, and leaves meetings that aren’t the community’s alone.',
      'The leads of the circles involved get the notes by email, with links to the tasks. People who aren’t on the portal yet are listed so their tasks can be passed on.',
      'The notes are saved to the community’s second brain too (summary and tasks; the transcript stays in the portal).',
      'Meetings has filters by circle, My circles and search, and every circle has a Meeting notes button. A meeting can be Circle only, for just that circle.',
      'On the board, a Drafts card shows the tasks waiting to be confirmed.',
    ],
  },
  {
    version: 'v4.20.0',
    date: '2026-11-17',
    title: 'Tasks with a time and a circle, and on the calendar',
    items: [
      'Tasks on the board can have a time as well as a date, and a circle (the project’s circle unless you choose another).',
      '+ Task on the board adds a one-off task for a circle, like a kitchen clean-up on Saturday at 4 PM. It goes into that circle’s Chores, made the first time.',
      'The calendar’s Tasks checkbox shows the board’s dated tasks. Click one to open it on the board. Tasks are added and changed on the board; the calendar is for events.',
      'Tasks drafted for you (for example from a meeting’s action items) show a Draft badge until a lead opens and saves them.',
      'Due dates no longer show a day early in time zones west of UTC.',
    ],
  },
  {
    version: 'v4.19.0',
    date: '2026-11-17',
    title: 'Meetings, and everyone works from the newest code',
    items: [
      'Meetings (Sonia’s, M18): upload a meeting recording and it’s transcribed and summarised by Fireflies, with action items by person and the full transcript. Meetings recorded straight in Fireflies come in too, marked for review. An optional module: on for communities that turn it on.',
      'Working on the code: every session starts with a check that pulls the newest code, shows what others changed and who is working on what right now, and warns when files overlap. Deploys are refused when the code isn’t on GitHub, is behind, or is older than what’s live, so one person’s deploy can’t undo another’s.',
      'The portal reports its version and commit at /api/version.',
    ],
  },
  {
    version: 'v4.18.2',
    date: '2026-11-16',
    title: 'How changes are made',
    items: [
      'Behind the scenes only: new working rules for the people and AI agents who build MyCoNet. Each change is now marked as for every community or for this one only, and community-only changes are logged.',
    ],
  },
  {
    version: 'v4.18.1',
    date: '2026-11-16',
    title: 'Week view like Google Calendar',
    items: [
      'On a computer or tablet, the Week view is now a time grid: hours down the side, one column per day, each event placed at its time and as tall as it lasts, so the rows line up across the week. Overlapping events sit side by side, all-day events sit in a strip at the top, and a red line marks the time now. It opens scrolled to the morning.',
      'On phones the Week view stays as it was, one card per day.',
    ],
  },
  {
    version: 'v4.18.0',
    date: '2026-11-16',
    title: 'Add events from a photo',
    items: [
      'Events › 📷 Add from a photo: take a photo of the schedule board, pick the week, and the AI reads the notes (about a minute or two). You check every event, fix anything misread, and add the ones you tick. Events already on the calendar are spotted and left unticked.',
      'The new events go to the linked Google calendar too, like any event posted from the form.',
      'Who can use it: admins, and the leads and people of one circle that admins choose under Linked calendars (on Protopia, Community Hosting).',
    ],
  },
  {
    version: 'v4.17.7',
    date: '2026-11-15',
    title: 'Weeks start on Monday',
    items: [
      'The Events calendar now runs Monday to Sunday, in the month and week views.',
    ],
  },
  {
    version: 'v4.17.6',
    date: '2026-11-14',
    title: 'Event categories from a set list',
    items: [
      'The category checkboxes are back above the calendar (undoing v4.17.5).',
      'When you post or edit an event, the category is now picked from a list (Food, Movement, Focus hours) instead of typed, so new categories can’t be added by accident.',
    ],
  },
  {
    version: 'v4.17.5',
    date: '2026-11-14',
    title: 'Tidier calendar filters',
    items: [
      'Event categories no longer add their own row of checkboxes above the calendar. The top shows just the kinds of events; categories still show as coloured dots on events and in the legend.',
    ],
  },
  {
    version: 'v4.17.4',
    date: '2026-11-14',
    title: 'Find your Big Five',
    items: [
      'Profile › Personality now invites you to take the free Big Five test at bigfivepersonality.me, then set the OCEAN sliders to match.',
    ],
  },
  {
    version: 'v4.17.3',
    date: '2026-11-14',
    title: 'Website scans stop on time',
    items: [
      'A website scan now always stops by itself within about 5 minutes, even on a big site full of links that don’t load, and gives up after a minute if the site doesn’t answer. Before, it could keep going for over an hour.',
      'Sites built only with JavaScript (the text appears only after the page runs) have nothing to read: the scan now says so straight away. Upload a document for those.',
      'While it reads, it shows how many pages it read and how many it tried.',
    ],
  },
  {
    version: 'v4.17.1',
    date: '2026-11-14',
    title: 'Easier to find: Change time',
    items: [
      'Change time is now a clear button with a clock, next to the event’s date.',
    ],
  },
  {
    version: 'v4.17.0',
    date: '2026-11-14',
    title: 'Changes go to Google Calendar',
    items: [
      'When someone changes the time of an event that came from your Google calendar, Google gets the new time too (just that date, for a repeating event).',
      'Public events posted in MyCoNet can now be added to your Google calendar, and later edits and deletion follow. Admins turn this on per calendar in Linked calendars: “Add public MyCoNet events to Google”.',
      'You’ll see “here and in Google Calendar” when it worked, or why Google wasn’t updated.',
    ],
  },
  {
    version: 'v4.16.5',
    date: '2026-11-14',
    title: 'Blueprint confirms imported answers',
    items: [
      'When you apply answers from an import, the Blueprint saves them straight away and confirms it: “✓ Blueprint updated: 24 answers saved.” If they can’t be saved, it says so.',
    ],
  },
  {
    version: 'v4.16.4',
    date: '2026-11-14',
    title: 'Anyone can change an event’s time',
    items: [
      'Everyone signed in can now change when an event starts and ends: open the event and tap Change time. Only the time; the rest stays with the host.',
      'This works on events from a linked calendar too, and the next sync won’t change the time back. The event shows who changed the time and when.',
    ],
  },
  {
    version: 'v4.16.3',
    date: '2026-11-13',
    title: 'Imports combine answers',
    items: [
      'When an import finds something for a question you’ve already answered, the AI now writes one answer that combines both, keeping every fact once, instead of adding the new text after yours. You see the combined answer before applying, and can still keep yours or replace it.',
    ],
  },
  {
    version: 'v4.16.2',
    date: '2026-11-13',
    title: 'Layout fixes, Achievements, and safer decisions',
    items: [
      'Blueprint › Import from a website now reads the whole site, not just 8 pages: every page it lists or links to, up to 300, with a running count and a Stop here button.',
      'Desktop: a new arrow in the top bar collapses the side menu for more room, and remembers your choice. (Thanks, Sonia.)',
      'Phones: pages with two columns no longer get cut off at the edge; they stack into one column. The Ask button no longer covers the end of the page. (Thanks, Sonia.)',
      'Profile photos: the Use photo button now looks clickable, and a new crop shows everywhere straight away, not only on the edit page. (Thanks, Sonia.)',
      'Contributions is now called Achievements in the menu and search. (Thanks, Sonia.)',
      'Join: only admins see Accept, Decline and Mark reviewing (they were the only ones who could use them), and the screen only changes when the decision is saved. (Thanks, Max.)',
      'Governance: whoever makes a proposal can withdraw it while it’s open, but can’t mark it passed or rejected. (Thanks, Max.)',
      'Agreements: new agreements always start as pending, and only admins and project leads can accept them. (Thanks, Max.)',
    ],
  },
  {
    version: 'v4.16.1',
    date: '2026-11-13',
    title: 'MyCoNet in the phone top bar',
    items: [
      'On phones, the top bar now shows MyCoNet above your community’s name, above the version.',
    ],
  },
  {
    version: 'v4.16.0',
    date: '2026-11-13',
    title: 'Fill the Blueprint from your website',
    items: [
      'Blueprint › Import now takes a website address too. It reads the page and up to 7 pages it links to (about, mission, governance…) and suggests answers, the same way it does for documents. Answers show which page they came from.',
      'Imports no longer overwrite what you have written. Where a question already has an answer, the new text is added after it; you can still choose Keep current or Replace it for each one.',
      'Every document or website you import is now saved in Setup › Documents, as shareable or sensitive, so the portal assistant can answer from it.',
    ],
  },
  {
    version: 'v4.15.8',
    date: '2026-11-13',
    title: 'Only admins and circle leads change the blueprint',
    items: [
      'The Blueprint can now be changed by any admin or circle lead, and only by them. Before, only the person who first set it up could save; other admins and circle leads could type in it but their changes were lost.',
      'If a change can’t be saved, the Blueprint now says so instead of losing it quietly.',
    ],
  },
  {
    version: 'v4.15.7',
    date: '2026-11-13',
    title: 'Find your personality type',
    items: [
      'Profile › Personality now invites you to find your Myers-Briggs type with the free test at 16personalities.com, then pick it.',
    ],
  },
  {
    version: 'v4.15.6',
    date: '2026-11-13',
    title: 'The calendar opens on today',
    items: [
      'A new Day view shows one day’s events in full, and the calendar now opens on it, on today. Use ‹ › to move a day at a time, or pick Week, Month or List.',
      'Tapping a day in Month opens that day. On a day with nothing on, it links to the next day that has something.',
    ],
  },
  {
    version: 'v4.15.5',
    date: '2026-11-13',
    title: 'Position your profile photo',
    items: [
      'When you choose a profile photo, you can drag and zoom it inside a circle. That exact crop is saved, so your photo looks the same everywhere. Thanks to Sonia.',
      'If a photo’s format can’t be opened (often iPhone HEIC photos), it tells you to use a JPG or PNG instead.',
    ],
  },
  {
    version: 'v4.15.4',
    date: '2026-11-13',
    title: 'Top bar fits on phones',
    items: [
      'On phones the top bar grows to fit, so the Modules button, the full-size logo and the version no longer spill below it. Your name there is shown as just your photo.',
    ],
  },
  {
    version: 'v4.15.1',
    date: '2026-11-13',
    title: 'One list of circle leads',
    items: [
      'The org chart, Ops › Circles and Blueprint › Circles now show the same lead for each circle. Change it in any of them and the others update straight away.',
      'Ops › Circles and the Blueprint also show the circle leads who have an account, and Ops marks the steward circle.',
    ],
  },
  {
    version: 'v4.15.0',
    date: '2026-11-13',
    title: 'Circle leads and the steward circle',
    items: [
      'Each circle on the org chart shows its lead’s name, even if they aren’t on the portal yet. Admins type or change it right on the card.',
      'A community can mark one circle as its stewards, the circle that looks after every circle. It sits at the top of the org chart, with the admins.',
    ],
  },
  {
    version: 'v4.14.1',
    date: '2026-11-13',
    title: 'You choose who sees your fears and healing journey',
    items: [
      'Profile › Edit › Goals & Growth now asks who can see your fears and healing journey: only you, full members, joining members and up, everyone signed up, or anyone. It starts at full members.',
      'Calendar events named like a circle find it even when the name is a little different, for example "Clean Circle" goes in the Cleaning circle.',
    ],
  },
  {
    version: 'v4.14.0',
    date: '2026-11-13',
    title: 'Public profiles and admin rights',
    items: [
      'Profiles have an “About you” bio and website, Instagram, LinkedIn and X links. Anyone can see your name, photo, headline, bio and links.',
      'Everything else on a profile (location, values, skills, personality, offers, requests, travel) is now only for people who have signed up. Visitors see those sections shaded, with an invitation to sign up.',
      'Only admins can edit other people’s profiles. Circle and project leads could before; project leads also no longer see every join application. Thanks to Max for finding and fixing both.',
    ],
  },
  {
    version: 'v4.13.2',
    date: '2026-11-12',
    title: 'A colour for each calendar',
    items: [
      'Daily events are green, Core events indigo, Community hosted pink and Tasks orange, on the calendar, the checkboxes and the legend. Categories like Food and Movement show as a small dot on each event.',
    ],
  },
  {
    version: 'v4.13.1',
    date: '2026-11-12',
    title: 'Event descriptions and comments',
    items: [
      'Every event has a comment thread. Everyone signed in can read it; full members can comment and delete their own comments, and admins can delete any.',
      'Full members can add a description to events from a linked Google calendar (+ Add a description in the event). Updates from Google never overwrite it.',
    ],
  },
  {
    version: 'v4.12.2',
    date: '2026-11-12',
    title: 'Passwords',
    items: [
      'Change your password any time from the menu › Change password, without an email.',
      'Password reset links work whichever way they were sent, and an expired link explains what to do next.',
      'If a reset email doesn\'t arrive, admins can now see why: every request is recorded for 30 days, including addresses typed slightly differently from the account (like a Gmail address without its dot).',
    ],
  },
  {
    version: 'v4.12.1',
    date: '2026-11-12',
    title: 'Show several calendars at once',
    items: [
      'The calendar\'s Daily events, Core events, Community hosted and Tasks are now checkboxes, so you can see any mix of them together. Categories like Food and Movement are checkboxes too.',
    ],
  },
  {
    version: 'v4.12.0',
    date: '2026-11-12',
    title: 'Daily events and categories',
    items: [
      'A new "Daily events" calendar for the community\'s rhythm, such as meals, movement and focus hours, alongside Core events, Community hosted and Tasks.',
      'Events can have a category ("Food", "Movement"…), with filter buttons and a colour for each.',
      'Linked calendars can sort their events: for example, everything titled Breakfast, Lunch or Dinner goes to Daily events › Food.',
    ],
  },
  {
    version: 'v4.11.0',
    date: '2026-11-11',
    title: 'Linked calendars',
    items: [
      'Admins can link the community\'s Google Calendar (or any calendar with an iCal link) from the Calendar page. Its events appear on the community calendar for the next three months and stay up to date: repeating events, changes and cancellations follow the original calendar.',
      'Events named after a circle, like "Farming Circle", are placed in that circle automatically.',
      'Linked events are marked as such and are edited in the original calendar.',
    ],
  },
  {
    version: 'v4.10.1',
    date: '2026-11-11',
    title: 'Working rules for contributors',
    items: [
      'The code now spells out how to contribute: every change goes on its own branch and in a pull request for review, never straight to the live version. The same rules are written for AI coding assistants.',
    ],
  },
  {
    version: 'v4.10.0',
    date: '2026-11-05',
    title: 'Home page: every module at a glance',
    items: [
      'The landing page and Home now open with "The portal at a glance": a card for every module with a one-line explanation, a jump to its preview further down, and a link to open it.',
      'A new section introduces the community assistant, with example questions that open the chat.',
      'The demo panels show the community\'s own name, and the Join preview shows the community\'s real values once they are written (until then, clearly labelled examples).',
    ],
  },
  {
    version: 'v4.9.0',
    date: '2026-11-05',
    title: 'Admin › Questions: what people ask the assistant',
    items: [
      'Every question asked to the community assistant is saved with its answer, who asked (or "Visitor") and when.',
      'Questions the community\'s material couldn\'t answer are flagged "No answer", in any language, so admins can see what to add to the Blueprint or the documents.',
      'New Admin › Questions tab next to Users: "Needs an answer" first, filters for All / Resolved / Dismissed, search, the full answer, notes, and Mark resolved / Dismiss / Reopen. The tab shows how many questions are waiting.',
      'The chat now says that questions are saved to improve the community\'s answers.',
    ],
  },
  {
    version: 'v4.8.0',
    date: '2026-11-05',
    title: 'The search bar works',
    items: [
      'Type in the top bar to find pages, members, projects, proposals, calendar events and circles. You only see what you are allowed to see.',
      'The last suggestion always asks the community assistant your question, so a search that finds nothing still gets an answer.',
      '⌘K (Ctrl+K on Windows) jumps to the search from anywhere; arrow keys and Enter pick a result.',
    ],
  },
  {
    version: 'v4.7.0',
    date: '2026-11-05',
    title: 'Bigger top bar, and a picture when the link is shared',
    items: [
      'The top bar is taller across the whole portal, with a bigger logo and community name.',
      'Sharing the portal\'s link (WhatsApp, Telegram, Slack, email, social media) now shows a preview picture, title and description. Admins set the picture in Blueprint › Look & feel (a screenshot of the home page works well); until then the banner is used. The logo also becomes the browser tab icon.',
    ],
  },
  {
    version: 'v4.6.0',
    date: '2026-11-05',
    title: 'Ask the community: a portal assistant',
    items: [
      'An "Ask <community>" button on every page opens a chat that answers questions from the community\'s Blueprint and documents, quoting where each answer comes from (for example "Handbook p. 12"). It answers in the language you write in, and says so when the material doesn\'t cover a question.',
      'Visitors can ask 2 questions before signing in; everyone signed in can keep asking.',
      'New Blueprint step, Documents: the community\'s library. Every upload asks what kind of document it is: Shareable (the assistant may use it for anyone) or Sensitive (only admins and circle leads get answers from it). The Blueprint import asks too, and adds the document.',
    ],
  },
  {
    version: 'v4.5.0',
    date: '2026-11-05',
    title: 'Blueprint import: faster, starts on its own, shows its progress',
    items: [
      'Dropping a document starts the import straight away: no separate "Scan" button.',
      'A live checklist shows what is happening: reading the PDF (page by page), finding what the document says about each question (per framework phase, with a running count), writing your answers, and looking for the logo and banner, with a timer.',
      'Much faster and more reliable on long, detailed documents: a fast model gathers the quotes, and the full model writes the answers. Before, a detailed 70-page handbook could take 30 minutes or fail.',
      'The logo and banner search runs at the same time as the text, and can be skipped.',
    ],
  },
  {
    version: 'v4.4.0',
    date: '2026-11-05',
    title: 'Blueprint import: reads the whole document, answers with sources',
    items: [
      'The document import now uses MiniMax M3. It reads up to about 400 pages, in one go for most documents (it used to cut documents into many small pieces, and big files failed with "Prompt too long").',
      'It works in two steps: first it collects quotes for every Blueprint question from the whole document, then it writes each answer from all of them. Answers that combine several pages come out as one answer instead of fragments.',
      'Each proposed answer shows how sure the AI is, the pages it came from, and a warning when the document contradicts itself or your current answer. Answers the AI isn\'t sure about start unticked.',
      'The review lists the questions the document doesn\'t cover, so you know what\'s left to write.',
      'Logo and banner: the AI now looks at the images from your PDF and marks its picks. Big image-heavy PDFs are handled safely, with a Skip button.',
      'If part of the scan fails, the rest of the answers are kept and the review says what was missing.',
    ],
  },
  {
    version: 'v4.3.0',
    date: '2026-11-04',
    title: 'Blueprint import finds your logo and banner',
    items: [
      'When an admin imports a PDF into the Blueprint, the wizard also looks through its images and suggests a logo (an image repeated across pages, or a small one on the cover) and a banner (a wide, high-resolution photo).',
      'The review screen shows them as thumbnails next to the proposed answers, with the best guesses selected where the community has none yet. Pick another, or None; they are saved together with the answers.',
    ],
  },
  {
    version: 'v4.2.1',
    date: '2026-11-04',
    title: 'Database hardening',
    items: [
      'Two internal database functions (the signup hook and the automatic security switch for new tables) can no longer be called from outside, and six functions now use a fixed search path. Nothing changes for members.',
    ],
  },
  {
    version: 'v4.2.0',
    date: '2026-11-04',
    title: "Each community's own look, and core updates by pull request",
    items: [
      'The top bar now reads "MyCoNet · <community name>", with the community\'s logo. The name also appears in the browser tab, the sign-in page, the landing page, Home and the footer.',
      'A banner image can run across the top of the landing page, Home and the Dashboard.',
      'New Blueprint setup step, "Look & feel": admins upload the logo and banner. Until they do, the Blueprint dashboard lists them as open setup items and admins see a prompt where the banner goes.',
      'For each community repo: a daily check opens a pull request when MyCoNet core has a new release, a drift check flags changes to core files, and `npm run upstream` sends an improvement back to core.',
    ],
  },
  {
    version: 'v4.1.0',
    date: '2026-11-04',
    title: 'Join: application questions and community values set in the Blueprint',
    items: [
      'The application form now shows each question from the Blueprint (Step 1.4 · First Agreements) with its own answer box. Admins see every answer, under the wording the applicant saw, plus the "anything else" note.',
      'Community values are edited in the Blueprint too: Step 1.4 has a new Community values section to add, edit, reorder and remove the values members sign.',
      'The joining steps stay the same for every community. If the values or questions haven\'t been written yet, those steps say so and link to Step 1.4 instead of showing an empty list.',
      'Fixed: with no values, the first joining step showed "Sign 0 more to continue" and couldn\'t be passed.',
      'The Blueprint can open on a given step: /blueprint?step=s1.4.',
    ],
  },
  {
    version: 'v4.0.0',
    date: '2026-11-03',
    title: 'MyCoNet core: one codebase for every community',
    items: [
      'MyCoNet is now a core that each community runs from, with its own database, hosting and settings. RTRN (Regen Hood 0) is the first community; Protopia is next.',
      'Each community\'s settings live in one file (instance/config.jsonc): name, web address, Cloudflare and Supabase. The community name and the "open sourced by The Regen Tribe Collective" credit come from there.',
      'Circles are the community\'s own: set during setup in the Blueprint\'s new Circles step. The AI document scan suggests circles (each with a quote from the document), or start from the neighborhood org chart template, whose roles become teams on the Circles page. Admins can rename, retire and restore circles.',
      'The Blueprint shows a reminder until the community has at least one circle.',
      'The Neighborhood Directory (M02) and Resources & Tools (M03) links are gone; they become a separate platform.',
      'Fixed: choosing Advisor in Admin › Users failed to save.',
    ],
  },
]

export default function ChangelogPage() {
  return (
    <div style={{ maxWidth: 740, margin: '0 auto', padding: '56px 24px 80px' }}>
      <div style={{ marginBottom: 48 }}>
        <div style={{
          display: 'inline-block', fontSize: 11, fontWeight: 600,
          letterSpacing: '0.1em', textTransform: 'uppercase',
          color: 'var(--accent)', background: 'var(--accent-soft)',
          padding: '3px 10px', borderRadius: 20, marginBottom: 16,
        }}>
          Release notes
        </div>
        <h1 style={{
          fontFamily: 'var(--display)', fontSize: 40, lineHeight: 1.1,
          letterSpacing: '-0.02em', marginBottom: 12,
        }}>
          Changelog
        </h1>
        <p style={{ color: 'var(--ink-2)', fontSize: 15, lineHeight: 1.6 }}>
          What's new in MyCoNet, release by release.
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
        {ENTRIES.map((entry, i) => (
          <div key={entry.version} className="changelog-timeline" style={{
            display: 'grid',
            gridTemplateColumns: '100px 1fr',
            gap: '0 28px',
            paddingBottom: 40,
          }}>
            {/* Left column — version + date */}
            <div className="changelog-meta" style={{ paddingTop: 3 }}>
              <div style={{
                fontFamily: 'var(--mono)', fontSize: 12, fontWeight: 700,
                color: 'var(--accent)', letterSpacing: '0.04em',
              }}>
                {entry.version}
              </div>
              <div style={{
                fontFamily: 'var(--mono)', fontSize: 10.5, color: 'var(--ink-4)',
                marginTop: 4, letterSpacing: '0.02em',
              }}>
                {entry.date}
              </div>
            </div>

            {/* Right column — content */}
            <div style={{
              borderLeft: '1px solid var(--rule)',
              paddingLeft: 28,
              position: 'relative',
            }}>
              {/* Timeline dot */}
              <div style={{
                position: 'absolute', left: -5, top: 6,
                width: 9, height: 9, borderRadius: '50%',
                background: i === 0 ? 'var(--accent)' : 'var(--rule)',
                border: '1.5px solid var(--surface)',
                boxShadow: `0 0 0 1.5px ${i === 0 ? 'var(--accent)' : 'var(--rule)'}`,
              }} />

              <div style={{
                fontFamily: 'var(--display)', fontSize: 20, marginBottom: 12,
                color: 'var(--ink)',
              }}>
                {entry.title}
              </div>

              <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {entry.items.map((item, j) => (
                  <li key={j} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    <span style={{ color: 'var(--ink-4)', flexShrink: 0, marginTop: 2, fontSize: 12 }}>—</span>
                    <span style={{ color: 'var(--ink-2)', fontSize: 14, lineHeight: 1.65 }}>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>

      <div style={{
        borderTop: '1px solid var(--rule)', paddingTop: 32, marginTop: 8,
        display: 'flex', alignItems: 'center', gap: 16,
      }}>
        <Link href="/" style={{
          fontSize: 13, color: 'var(--ink-3)', fontWeight: 500,
          display: 'flex', alignItems: 'center', gap: 6,
        }}>
          ← Back to home
        </Link>
        <span style={{ color: 'var(--rule)', fontSize: 12 }}>|</span>
        <Link href="/blueprint" style={{ fontSize: 13, color: 'var(--ink-3)', fontWeight: 500 }}>
          Open Blueprint Wizard
        </Link>
      </div>
    </div>
  )
}
