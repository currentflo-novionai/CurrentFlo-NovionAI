// Novion v28: Free tools. Each example app gets a page written for the people who search for what it does
// (/tools/potluck-sign-up-sheet), with the app running on the page, how it works, questions people ask, and a box that
// turns the example into the visitor's own copy. /tools lists them all. The sitemap carries them, and the cron tells
// IndexNow search engines (Bing and others) when the list changes. Google finds them through the sitemap.
// House rule: no template literals.
import { now, sha256, b64url } from "./util.js";
import { one, run } from "./db.js";
import { listed25, CSS25, ring25, SITE22 } from "./explore.js";

const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const ld = (o) => "<script type=\"application/ld+json\">" + JSON.stringify(o).replace(/</g, "\\u003c") + "</script>";
export const INDEXNOW_KEY = "6a1f0c9e4b7d42e8a3c5f1b2d8e9a0c4";
const PH_KEY = "phc_mxq6CpdKdytX7bLPMnAHheXhKwrkUUW7cdpYqtk8ng3f";
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse|pagespeed|monitor|uptime|curl|wget|python|httpclient|go-http|axios|node-fetch|okhttp|java\//i;

const GROUPS = [
  ["events", "Plan an event", "Sign-up sheets, a tournament bracket and a trivia game for parties, teams and volunteers."],
  ["party", "Party games", "Question and word games for parties, classrooms and road trips."],
  ["random", "Pick at random", "Coins, dice, wheels and teams, fair every time."],
  ["business", "For your small business", "Pages customers use on their phones. What they send goes straight to you."],
  ["money", "Money", "Quick math for the bill and for savings."],
  ["ai", "Study and cook with AI", "Type or paste a few things, and AI does the rest."],
  ["friends", "Play with friends", "Make a room, send the link and play together. Nobody needs an account."],
  ["games", "Games and music", "Quick games and a beat maker that run in the browser, on a phone or a computer."]
];

// Shared answers for the pages that make the visitor their own copy.
const FREE_MAKE = ["Is it free?", "It's free to try. You can make yours and share the link without an account. Make a free account to keep it and to get an email when people send something."];
const CHANGE_LATER = ["Can I change it after I share the link?", "Yes. Ask Novion for the change in plain words, and the same link and QR code keep working."];

// s: page address. app: the example's name on Novion (/a/...). kind: "make" pages are examples to copy, "use" pages work as they are.
const TOOLS = [
  { s: "potluck-sign-up-sheet", app: "block-party-rsvp", kind: "make", g: "events",
    title: "Free Potluck Sign-Up Sheet You Share by Link",
    desc: "Make a free online potluck sign-up sheet. Guests say they're coming and what dish they'll bring, and everyone sees the headcount and the food list.",
    h1: "Free potluck sign-up sheet",
    lead: "Guests open the link, say how many are coming and what dish they'll bring. Everyone sees the headcount and the potluck list, so you don't end up with six bags of chips. Names and phone numbers go only to you.",
    note: "This is a live example for a made-up block party. Try it the way a guest would, with a made-up name.",
    steps: [["Describe your event", "Say the date, the place and what guests should know. Novion copies this sign-up sheet and changes it to fit."], ["Share the link", "Send it to your group chat or print the QR code. Guests don't need an account or an app."], ["Watch the list fill up", "The headcount and the dish list update for everyone. You see names, phone numbers and notes in Novion."]],
    ask: "Describe your potluck", ph: "Our office holiday potluck, Friday Dec 19 at noon in the break room. Ask people to pick a main, a side or a dessert.",
    faq: [["Do my guests need an account?", "No. Guests open the link and fill in a short form on a phone or a computer. There's nothing to install."],
      ["Who can see what people signed up for?", "Everyone sees the headcount and the list of dishes, with no names attached. Names, phone numbers and notes go only to you, the host."],
      ["Can I stop people bringing the same dish?", "Yes. Ask for it when you make yours, for example \"split the list into mains, sides and desserts and show what's still needed\". Novion changes the page for you."],
      FREE_MAKE, CHANGE_LATER] },
  { s: "volunteer-sign-up-sheet", app: "volunteer-shifts", kind: "make", g: "events",
    title: "Free Volunteer Sign-Up Sheet with Shift Limits",
    desc: "Make a free volunteer sign-up sheet. Volunteers pick a shift, see the spots left, and full shifts close on their own. Contact details go only to you.",
    h1: "Free volunteer sign-up sheet",
    lead: "Volunteers pick a shift and see how many spots are left. When a shift is full it closes by itself, and names and phone numbers go only to the coordinator.",
    note: "This is a live example for a made-up food bank. Try it the way a volunteer would, with a made-up name.",
    steps: [["Describe your shifts", "Say the event, the days, the shifts and how many people each one needs. Novion copies this sheet and sets it up."], ["Share the link", "Post it in an email, a group chat or on a flyer with the QR code. Volunteers don't need an account."], ["See who's coming", "Spots update live as people sign up. You see each volunteer's name, phone and notes in Novion."]],
    ask: "Describe your shifts", ph: "Volunteers for our school book fair, March 3 to 5. Three shifts a day with 4 people each.",
    faq: [["Do volunteers need an account?", "No. They open the link, pick a shift and leave a name and phone number."],
      ["What happens when a shift fills up?", "It closes automatically. If two people pick the last spot at the same moment, the second is asked to choose another shift."],
      ["Who can see volunteers' names?", "Only you. The page shows anonymous counts of spots taken and spots left."],
      FREE_MAKE, CHANGE_LATER] },
  { s: "trivia-game-with-friends", app: "quiz-clash", kind: "use", g: "events",
    title: "Trivia Game to Play with Friends Online, Free",
    desc: "Host a trivia game from one phone while friends join with a room code on theirs. Ten questions, 20 seconds each, and faster right answers score more.",
    h1: "Trivia game to play with friends",
    lead: "One phone hosts and everyone else joins with a room code on their own phone. Ten general knowledge questions, 20 seconds each, and faster right answers score more.",
    steps: [["Host a game", "Type your name and press Host a game. You get a short room code."], ["Friends join", "They open this page on their phones, press Join with a code and type it in."], ["Play", "Everyone answers at the same time. Final standings show who won."]],
    ask: "Want your own questions?", ph: "Make it about 90s movies, with 15 questions and 30 seconds each.",
    faq: [["Do players need an account or an app?", "No. Everyone plays in the browser on their own phone, tablet or computer."],
      ["How does scoring work?", "Right answers score points, and faster right answers score more."],
      ["Can I use my own questions?", "Yes. Type your topic, or paste your questions, into the box below. Novion makes your own version of the game."]] },

  { s: "painting-cost-calculator", app: "painting-quote", kind: "make", g: "business",
    title: "Painting Cost Calculator: Instant Quote Page for Painters",
    desc: "A painting cost calculator customers use on your website: pick rooms, wall area, coats and trim, see a price range, then send you the job request.",
    h1: "Painting cost calculator",
    lead: "Pick the rooms, the wall area, the number of coats and the trim, and see a price range right away. Painters: make it yours with your own rates, so customers see a number and you get the job request.",
    note: "This is a live example for a made-up painting company. Its prices are sample rates, about $2.35 per square foot of wall for two coats before trim and extras, so treat the number as a rough range. Use a made-up name if you try the form.",
    steps: [["Set your rates", "Tell Novion your price per square foot, your trim and door prices, and anything you charge extra for."], ["Put it on your website", "Share the link, or link to it from your site and your Google Business profile."], ["Get job requests", "Customers see a price range first. When they send a request, you get their name, phone and email in Novion."]],
    ask: "Make it yours", ph: "My company is Rivera Painting in Tucson. $3 per square foot for walls, $150 per door, ceilings extra. Exterior jobs by phone only.",
    faq: [["How is the estimate worked out?", "It multiplies the wall area by a base rate, adjusts for the rooms you pick and the number of coats, then adds trim, doors, ceilings, furniture moving and premium paint if you choose them. It shows a range from about 8% below to 18% above that figure."],
      ["Is this a real painting company?", "No. Northside Painting is made up, so nobody will call you about a request sent from the example. Make your own copy to collect real requests."],
      ["Can I use my own prices and services?", "Yes. Describe them in the box below, for example your rate per square foot and what you charge for doors, and Novion changes the calculator to match."],
      FREE_MAKE, CHANGE_LATER] },
  { s: "qr-code-menu", app: "table-menu", kind: "make", g: "business",
    title: "Free QR Code Menu for Your Restaurant",
    desc: "Make a free QR code menu. Guests scan at the table and get your menu on their phone, with filters, a running total with tax and tip, and a server ticket.",
    h1: "Free QR code menu for your restaurant",
    lead: "Guests scan a code at the table and your menu opens on their phone, with filters for vegetarian, spicy and gluten-free and a running total with tax and tip. When they're ready, they show the ticket to the server.",
    note: "This is a live example for a made-up taqueria. Tap + on a few dishes to see the ticket.",
    steps: [["List your menu", "Paste your dishes and prices, or describe them. Novion copies this menu and fills in yours."], ["Print the QR code", "Open your menu's Share button to get its QR code, then print it for the tables."], ["Change it any time", "Ask Novion to change a price or add a special. The same QR code keeps working."]],
    ask: "Describe your menu", ph: "Rosa's Diner. Breakfast all day: pancakes $9, two eggs any style $8, coffee $2.50. Tax 8.25%.",
    faq: [["Do guests order through it?", "No. The menu builds a ticket on the guest's phone to show the server, and nothing is sent to the kitchen. If you want orders sent to you, ask for that when you make yours."],
      ["Do guests need an app?", "No. Any phone camera can scan the code, and the menu opens in the browser."],
      ["Where do I get the QR code?", "Every page you publish with Novion has a Share button with its own QR code, ready to print."],
      FREE_MAKE, CHANGE_LATER] },
  { s: "online-order-form", app: "corner-cup", kind: "make", g: "business",
    title: "Free Online Order Form for Pickup Orders",
    desc: "Make a free online order form for your shop. Customers pick items, choose a pickup time and send the order. You see each order and they pay at pickup.",
    h1: "Free online order form for pickup",
    lead: "Customers pick items from your menu, choose a pickup time and send the order. You see each order in Novion, and they pay when they pick up.",
    note: "This is a live example for a made-up coffee shop, so no coffee gets made. Use a made-up name and number if you try it.",
    steps: [["Describe your shop", "Give Novion your items, prices and hours. It copies this order page and fills in yours."], ["Share the link", "Put it on your website, Instagram bio or Google Business profile."], ["Get orders", "Each order arrives in Novion with the items, the pickup time and the customer's name and phone."]],
    ask: "Describe your shop", ph: "Sunrise Bakery. Sourdough $8, croissants $4, cinnamon rolls $5. Pickup 7am to 2pm, closed Mondays.",
    faq: [["Do customers pay online?", "Not in this example. Customers pay when they pick up. You can ask Novion about adding payments when you make yours."],
      ["How do I hear about new orders?", "Orders arrive in Novion. With a free account, Novion also emails you when new ones come in."],
      FREE_MAKE, CHANGE_LATER] },
  { s: "booking-request-form", app: "dog-groomer-booking", kind: "make", g: "business",
    title: "Free Booking Request Form for Service Businesses",
    desc: "Make a free booking request form. Customers pick a service, size and time, see the price, and send you a request. You confirm each one yourself.",
    h1: "Free booking request form",
    lead: "Customers pick a service, a day and a time window, see the price, and send you a request. No payment is taken, and you confirm each booking yourself.",
    note: "This is a live example for a made-up mobile dog groomer. Use a made-up name and number if you try it.",
    steps: [["Describe your services", "List your services, prices and hours. Novion copies this booking page and fills in yours."], ["Share the link", "Put it on your website, in your bio, or send it to customers."], ["Confirm requests", "Each request arrives in Novion with the service, the time and the customer's details. You call or text to confirm."]],
    ask: "Describe your business", ph: "Bright Smiles house cleaning. Standard clean $120, deep clean $220, move-out $300. Mornings or afternoons, Monday to Saturday.",
    faq: [["Does it take payments or deposits?", "No. It collects requests. You confirm the time and the price with the customer yourself."],
      ["Will two people book the same slot?", "It sends requests rather than booking slots, so you decide which ones to accept. If you want slots that close when taken, ask for that when you make yours."],
      FREE_MAKE, CHANGE_LATER] },
  { s: "waitlist-page", app: "ember-lane", kind: "make", g: "business",
    title: "Free Coming Soon Page with a Waitlist",
    desc: "Make a free coming soon page. Visitors join your waitlist with their email and see a live count of who's waiting. You get the list.",
    h1: "Coming soon page with a waitlist",
    lead: "A launch page where people join with their email and see a live count of who's waiting. You get the list of emails in Novion.",
    note: "This is a live example for a made-up hot sauce brand. Use a made-up email if you try it.",
    steps: [["Describe your launch", "Say what you're launching and when. Novion copies this page and writes yours."], ["Share the link", "Post it wherever your future customers are."], ["Collect emails", "Every signup goes to you in Novion, and the count on the page goes up for everyone."]],
    ask: "Describe your launch", ph: "Pine & Thread, handmade dog collars. Launching in March. Give the first 50 people 20% off.",
    faq: [["Does it email the people on my list?", "No. It collects the emails for you. You write to them yourself when you launch."],
      ["Can visitors see who else signed up?", "No. They only see the total count. The emails go only to you."],
      FREE_MAKE, CHANGE_LATER] },
  { s: "customer-poll", app: "flavor-vote", kind: "make", g: "business",
    title: "Free Customer Poll with Live Results",
    desc: "Make a free customer poll. People tap their favorite, one vote each, and everyone sees the results update live.",
    h1: "Customer poll with live results",
    lead: "Customers tap their favorite, one vote each, and the results update live for everyone on the page.",
    note: "This is a live example for a made-up ice cream shop. Your vote counts on the example's results.",
    steps: [["Write your question", "Say what you're asking and list the choices. Novion copies this poll and sets it up."], ["Share the link", "Post it, text it, or put the QR code on the counter."], ["Watch the results", "Votes show up live for you and for everyone who opens the page."]],
    ask: "Describe your poll", ph: "Which class should our gym add on Saturdays? Spin, yoga, boxing or a running club.",
    faq: [["Can people vote twice?", "Each browser gets one vote. Someone could still vote again from another device, so it's best for fun and feedback, not for elections."],
      FREE_MAKE, CHANGE_LATER] },

  { s: "split-the-bill-calculator", app: "bill-splitter", kind: "use", g: "money",
    title: "Split the Bill Calculator with Tip",
    desc: "Free split the bill calculator. Enter the bill, pick a tip and the number of people, and see what each person owes. Round up and copy the summary.",
    h1: "Split the bill calculator",
    lead: "Enter the bill, pick a tip and the number of people, and see what each person owes. Round shares up to whole dollars if you like, then copy the summary to your group chat.",
    steps: [["Enter the bill", "Type the total from the receipt."], ["Pick the tip and the people", "Choose a tip from 0 to 30% and how many people are splitting."], ["Read each share", "Round up to whole dollars if you want, then copy the summary."]],
    ask: "Want a different version?", ph: "Let each person enter what they ordered, then split tax and tip by what they had.",
    faq: [["How is the tip worked out?", "The tip is a percentage of the bill you type in, and the total is split evenly between everyone."],
      ["What does round shares up do?", "Each person pays a whole-dollar amount, and the few cents left over go to the tip."],
      ["Is my bill saved anywhere?", "No. The numbers stay on your device."],
      ["Can I split by what each person ordered?", "This one splits evenly. Type that into the box below and Novion builds a version that splits by item."]] },
  { s: "savings-calculator", app: "savings-growth", kind: "use", g: "money",
    title: "Savings Calculator with Compound Interest",
    desc: "Free savings calculator with compound interest. Set a starting amount, monthly deposit, yearly return and years, and see how your savings could grow.",
    h1: "Savings calculator with compound interest",
    lead: "Drag the sliders for your starting amount, monthly deposit, yearly return and number of years. See what your savings could grow to, how much of it you put in, and how much came from interest.",
    steps: [["Set where you start", "Choose your starting amount and how much you'll add each month."], ["Pick a return and a time", "Choose a yearly return and how many years to let it grow."], ["Read the result", "The chart shows your balance against what you deposited, year by year."]],
    ask: "Want a different version?", ph: "Add a savings goal and show the month I'd reach it, plus a line for inflation at 3%.",
    faq: [["How is the interest calculated?", "Interest compounds monthly at the yearly return you choose, and your monthly deposit is added at the end of each month."],
      ["What yearly return should I use?", "It depends on where the money is kept, and rates change. Try a few values to see the range. The result is an illustration, not a promise of what you'll earn."],
      ["Is my information saved?", "No. Everything is worked out on your device."]] },

  { s: "ai-flashcard-maker", app: "notecard", kind: "use", g: "ai",
    title: "AI Flashcard Maker: Turn Notes into Flashcards",
    desc: "Free AI flashcard maker. Paste your notes and AI turns them into question-and-answer cards, then study them with cards you miss coming back around.",
    h1: "AI flashcard maker",
    lead: "Paste your notes and AI turns them into question-and-answer flashcards. Study them right here: flip each card, mark it \u201cknow it\u201d or \u201cnot yet\u201d, and the ones you miss come back around until you know them all.",
    steps: [["Paste your notes", "Class notes, a summary or a chapter outline all work."], ["Generate the cards", "AI writes the questions and short answers and names the deck."], ["Study", "Flip cards and sort them. The \u201cnot yet\u201d ones come back until you know them."]],
    ask: "Want a different version?", ph: "Add a quiz mode with multiple choice answers, and let me export the cards.",
    faq: [["Where are my decks saved?", "In this browser on your device. They aren't tied to an account."],
      ["What happens to the notes I paste?", "They're sent to Novion's AI to write the cards. Up to about 12,000 characters of notes are used for one deck."],
      ["Do I need an account?", "No. Paste your notes and start."]] },
  { s: "recipe-ideas-from-ingredients", app: "fridge-chef", kind: "use", g: "ai",
    title: "What Can I Make With What I Have? Free AI Recipe Ideas",
    desc: "Type what's in your fridge and AI suggests three dinners you can make tonight, with steps, time and anything you'd need to buy.",
    h1: "What can I make with what I have?",
    lead: "Type what's in your fridge, pick a vibe, and AI suggests three dinners you can make tonight. Each one comes with the time it takes, short steps and anything you'd still need to buy.",
    steps: [["Add your ingredients", "Type them in or tap the common ones."], ["Pick a vibe", "Tell it the kind of dinner you're in the mood for."], ["Get three ideas", "Each idea lists what it uses, what's missing and the steps."]],
    ask: "Want a different version?", ph: "Make it plan five weeknight dinners at once and give me one shopping list.",
    faq: [["Does it only use what I typed?", "It builds the dinners mostly from your ingredients and assumes a few pantry basics like oil, salt, pepper and spices. Anything else it needs is listed as missing."],
      ["Do I need an account?", "No. Type your ingredients and press the button."]] },

  { s: "typing-race", app: "turbo-type", kind: "use", g: "friends",
    title: "Typing Race: Race Friends Online, Free",
    desc: "Race your friends in a live typing race. Make a room, send the link, and everyone types the same sentence. The fastest go on the world leaderboard.",
    h1: "Typing race with friends",
    lead: "Make a room, send the link, and everyone types the same sentence at the same time. Live cars show who's ahead, and your best words per minute can go on the world leaderboard. Solo races work too.",
    steps: [["Make a room", "Type a racer name and press Create room."], ["Invite friends", "Send the invite link. Friends join from any device."], ["Race", "The host starts the race. Fastest finisher takes the flag."]],
    ask: "Want a different version?", ph: "Use quotes from famous books, and add a practice mode that shows my mistakes.",
    faq: [["Do my friends need an account?", "No. They open the link, type a name and join."],
      ["Can I race on my own?", "Yes. Start a race with nobody else in the room to beat your own words per minute."],
      ["How do I get on the leaderboard?", "Finish a race. Your best words per minute from completed races goes on the world board."]] },
  { s: "four-in-a-row-online", app: "four-in-a-row", kind: "use", g: "friends",
    title: "Four in a Row Online: Play a Friend by Link",
    desc: "Play four in a row online with a friend. Create a game, send the link, and drop discs in real time. No accounts and no download.",
    h1: "Four in a row online",
    lead: "The classic drop-four game, live with a friend. Create a game, send the link, and take turns dropping discs. First to get four in a row wins.",
    steps: [["Create a game", "Press Create game to get a room code and an invite link."], ["Send the link", "Your friend opens it and joins. No account needed."], ["Play", "Red goes first. Hit Rematch to play again."]],
    ask: "Want a different version?", ph: "Make the board bigger and add a computer player for when nobody's around.",
    faq: [["Does my friend need an account?", "No. They open your link and join."],
      ["Can we play on different devices?", "Yes. One of you can be on a phone and the other on a computer."],
      ["Can I play against the computer?", "Not in this version. Ask for it in the box below and Novion builds you one."]] },
  { s: "draw-together-online", app: "common-sketch", kind: "use", g: "friends",
    title: "Draw Together Online on One Shared Canvas",
    desc: "Draw together online with friends. Send the link and everyone draws on the same canvas at the same time. Free, no sign-up.",
    h1: "Draw together online",
    lead: "Send the link and everyone draws on the same canvas at the same time. Pick ink and brush size, undo your own strokes, or clear the board for everyone.",
    steps: [["Open a board", "You get a room code as soon as the page opens."], ["Invite people", "Press Invite and send the link."], ["Draw", "Everyone's strokes show up for everyone, live."]],
    ask: "Want a different version?", ph: "Add a word-guessing game where one person draws and the others guess.",
    faq: [["Do the people I invite need an account?", "No. They open the link and start drawing."],
      ["Can I undo a mistake?", "Yes. Undo removes your own last stroke without touching anyone else's."]] },

  { s: "brick-breaker", app: "neon-brick-breaker", kind: "use", g: "games", full: true,
    title: "Brick Breaker: Free Online Game, No Download",
    desc: "Play brick breaker free online. Steer the paddle with your finger or mouse and smash every brick across three levels. Works on phones and computers.",
    h1: "Brick breaker",
    lead: "Steer the paddle with your finger or mouse and smash every brick across three levels. It works on phones and computers, with nothing to download.",
    steps: [["Press Start", "On a phone, drag your finger. On a computer, move the mouse."], ["Launch the ball", "Tap to serve, then keep it in play with the paddle."], ["Clear the levels", "Break every brick to move on. There are three levels."]],
    ask: "Want your own version?", ph: "Add power-ups that split the ball, and ten levels that get faster.",
    faq: [["Does it work on a phone?", "Yes. Drag your finger to steer. For the best fit, open it full screen."],
      ["Do I need to download anything?", "No. It runs in the browser."]] },
  { s: "snake-game", app: "neon-serpent", kind: "use", g: "games", full: true,
    title: "Snake Game Online with Levels and a Leaderboard",
    desc: "Play snake online free. Eat the orbs, dodge the walls and your own tail, level up every five orbs, and put your score on the world leaderboard.",
    h1: "Snake game with levels",
    lead: "Eat the orbs and dodge the walls and your own tail. Every five orbs is a new level: the snake speeds up, and from level 3 walls appear. Save your score to the world leaderboard.",
    steps: [["Start", "Use the arrow keys or WASD on a computer, or swipe on a phone."], ["Level up", "Every five orbs is the next level. Space pauses."], ["Save your score", "Enter three letters to put it on the world board."]],
    ask: "Want your own version?", ph: "Make it two-player on one keyboard, with power-ups that slow time.",
    faq: [["Does it work on a phone?", "Yes. Swipe to turn. For the best fit, open it full screen."],
      ["Who sees the leaderboard?", "Everyone who opens the game. Scores show the three letters you enter."]] },
  { s: "paper-plane-game", app: "paper-plane", kind: "use", g: "games", full: true,
    title: "Paper Plane Game: One-Tap Flying, Free Online",
    desc: "A free one-tap paper plane game. Tap, click or press space to fly through the gaps between towers and beat your best flight.",
    h1: "Paper plane game",
    lead: "Tap, click or press space to fly a paper plane through the gaps between the towers. Count the towers you clear and beat your best flight.",
    steps: [["Take off", "Press Take off."], ["Keep it flying", "Tap, click or press space to climb."], ["Beat your best", "Your best flight is saved on this device."]],
    ask: "Want your own version?", ph: "Add coins to collect and a shop to change the plane's color.",
    faq: [["Does it work on a phone?", "Yes. Tap anywhere to fly. For the best fit, open it full screen."],
      ["Do I need to download anything?", "No. It runs in the browser."]] },
  { s: "online-drum-machine", app: "drum-machine", kind: "use", g: "games", full: true,
    title: "Online Drum Machine: Free 16-Step Beat Maker",
    desc: "A free online drum machine. Press play, tap the 16 steps to build a beat, and change the tempo, swing and presets. Runs in your browser.",
    h1: "Online drum machine",
    lead: "A 16-step drum machine in your browser. Press play, tap the squares to build a beat, and change the tempo, swing and presets as it loops.",
    steps: [["Press Play", "Or press space. Start from a preset if you like."], ["Tap the steps", "Each row is a drum. Light up the steps where it should hit."], ["Shape the groove", "Change the tempo and swing until it feels right."]],
    ask: "Want your own version?", ph: "Add a bass line row, more drum sounds and a way to save my beats.",
    faq: [["Can I use the keyboard?", "Yes. Space plays and stops, 1 to 4 play each sound, and C clears the pattern."],
      ["Why is there no sound?", "Phones and browsers often keep sound off until you tap the page. Press Play once, and check your phone isn't on silent."]] },

  { s: "flip-a-coin", app: "coin-flip", kind: "use", g: "random",
    title: "Flip a Coin Online: Heads or Tails",
    desc: "Flip a coin online for heads or tails. Tap to flip, play best of 3, flip 10 at once, and keep a running count of heads, tails and streaks.",
    h1: "Flip a coin",
    lead: "Tap the coin or press the space bar for heads or tails. Play best of 3, flip ten times at once, and watch the running count of heads, tails and your longest streak.",
    steps: [["Flip", "Tap the coin or the button, or press the space bar."], ["Settle it", "Turn on Best of 3, and the first side to win twice takes it."], ["See the count", "Heads, tails and the longest streak add up as you go."]],
    ask: "Want your own version?", ph: "Make a custom coin with our team names on each side and a sound when it lands.",
    faq: [["Is it really 50/50?", "Yes. Each flip uses your browser's secure random numbers, so heads and tails are equally likely and every flip is independent of the last one."],
      ["Can I flip more than once at a time?", "Yes. Flip 10 times shows how many heads and tails came up."],
      ["Does it remember my flips?", "The count stays in this browser until you press Reset. Nothing is sent anywhere."]] },
  { s: "dice-roller", app: "dice-roller", kind: "use", g: "random",
    title: "Dice Roller: Roll 1 to 6 Dice Online",
    desc: "Roll dice online. Pick 1 to 6 dice and D4, D6, D8, D10, D12 or D20, see the total, hold dice between rolls and look back at your last rolls.",
    h1: "Dice roller",
    lead: "Pick how many dice and what kind, from D4 to D20, then roll. You see each die and the total, you can hold dice between rolls, and your last 30 rolls stay listed.",
    steps: [["Pick your dice", "Choose 1 to 6 dice and the kind: D4, D6, D8, D10, D12 or D20."], ["Roll", "Tap Roll or press the space bar. The total shows with each die."], ["Hold and reroll", "Tap a die to hold it, then roll again to reroll the rest."]],
    ask: "Want your own version?", ph: "Add dice pools for my tabletop game with modifiers like 2d6+3, and color the dice.",
    faq: [["Are the rolls random?", "Yes. Every die uses your browser's secure random numbers, with no lean toward any face."],
      ["Can I roll a D20?", "Yes. Pick D20 and roll up to six of them at once."],
      ["What does holding a die do?", "A held die keeps its number on the next roll, for games where you reroll only some of the dice."]] },
  { s: "random-name-picker", app: "spin-the-wheel", kind: "use", g: "random",
    title: "Random Name Picker Wheel: Spin to Choose",
    desc: "Type names, spin the wheel and let it pick someone at random. Remove winners as you go, shuffle the list, and use it for raffles, classes and games.",
    h1: "Random name picker wheel",
    lead: "Type or paste names, one per line, then spin. The wheel picks one at random. You can take each winner off the wheel as you go, which is handy for raffles, turns and classroom questions.",
    steps: [["Add names", "Type or paste them, one per line. Up to 200 fit on the wheel."], ["Spin", "Tap the wheel or the Spin button. The pointer lands on the pick."], ["Keep going", "Turn on taking the winner off the wheel to pick a second and third place, or to give everyone a turn."]],
    ask: "Want your own version?", ph: "Make it a raffle wheel with ticket numbers, confetti for the winner and a list of past winners.",
    faq: [["Is the wheel fair?", "Yes. The pick is made with your browser's secure random numbers, and every name has the same chance."],
      ["Is my list saved?", "It stays in this browser, so it's there next time. Nothing is sent anywhere."],
      ["Can I use it in a classroom?", "Yes. Paste your class list and turn on taking the winner off the wheel, so nobody is picked twice."]] },
  { s: "decision-maker", app: "spin-the-wheel", kind: "use", g: "random",
    title: "Decision Maker Wheel: Let the Wheel Choose",
    desc: "Can't decide? Type your options, spin the wheel and let it choose for you. Good for dinner, movie night, chores and any choice you keep putting off.",
    h1: "Decision maker wheel",
    lead: "Can't decide? Type your options, one per line, and spin. The wheel picks one at random, so you can stop going back and forth. Tap What's for dinner? to see how it works.",
    steps: [["List your options", "Type each choice on its own line."], ["Spin", "Tap the wheel and watch where the pointer lands."], ["Go with it", "Or spin again for best of three. Nobody has to know."]],
    ask: "Want your own version?", ph: "Make a dinner picker with my 20 go-to meals, and let me mark the ones we already had this week.",
    faq: [["How does it choose?", "At random, and every option gets the same chance."],
      ["Can I ask a yes or no question?", "Yes. Type Yes and No as the two options, or use the yes or no wheel in the free tools."],
      ["Will it remember my options?", "They stay in this browser for next time."]] },
  { s: "yes-or-no-wheel", app: "yes-or-no-wheel", kind: "use", g: "random",
    title: "Yes or No Wheel: Spin for an Answer",
    desc: "Ask a question and spin the yes or no wheel for an answer. Add maybe as a third choice, and keep count of every yes and no you get.",
    h1: "Yes or no wheel",
    lead: "Type your question if you like, then spin. The wheel lands on yes or no, or turn on maybe for a third answer. It keeps count, so you can play best of three.",
    steps: [["Ask", "Type your question, or just think it."], ["Spin", "Tap the wheel, or press Enter after typing."], ["Read the answer", "Switch to Yes, No or Maybe when two answers aren't enough."]],
    ask: "Want your own version?", ph: "Make a fortune wheel with 12 funny answers and a spooky sound.",
    faq: [["Is it random?", "Yes. Each spin is picked with secure random numbers, so yes and no are equally likely."],
      ["Can I add maybe?", "Yes. Choose Yes, No or Maybe under the wheel."],
      ["Is my question saved?", "No. Only the count of answers stays in this browser."]] },
  { s: "would-you-rather-questions", app: "would-you-rather", kind: "use", g: "party",
    title: "Would You Rather Questions with Live Results",
    desc: "50 fun would you rather questions for kids, families and friends. Pick an answer and see what percent of everyone else chose the same thing.",
    h1: "Would you rather questions",
    lead: "Fifty would you rather questions for kids, families and friends. Pick an answer and see right away what percent of everyone who played chose the same thing.",
    steps: [["Read the question", "Out loud works best with a group."], ["Pick one", "Tap your answer, or press 1 or 2."], ["See the results", "The bars show how everyone else answered. Then go on to the next one."]],
    ask: "Want your own questions?", ph: "Make a would you rather game about our office, with 20 questions I write myself.",
    faq: [["Are the questions kid-friendly?", "Yes. They're written for all ages, about superpowers, food, travel and everyday choices."],
      ["Where do the percentages come from?", "From everyone who has answered that question on this page. Only the totals are counted, not who voted."],
      ["Can I change my answer?", "Each browser gets one vote per question, which keeps the results fair."],
      ["Can I add my own questions?", "Yes. Describe them in the box below, and Novion builds your own version."]] },
  { s: "this-or-that-questions", app: "this-or-that", kind: "use", g: "party",
    title: "This or That Questions: Pick One, See Results",
    desc: "50 quick this or that questions, from cats or dogs to beach or mountains. Tap your pick and see what everyone else chose, live.",
    h1: "This or that questions",
    lead: "Fifty quick this or that questions, from cats or dogs to beach or mountains. Tap your pick and see right away how everyone else answered.",
    steps: [["Read the pair", "Say it out loud, or pass the phone around."], ["Pick one", "Tap your answer, or press 1 or 2."], ["See the results", "The bars show how everyone else picked."]],
    ask: "Want your own questions?", ph: "Make a this or that game for our wedding guests, all about the two of us.",
    faq: [["Who are these for?", "Anyone. They work as quick icebreakers for classrooms, parties, road trips and team meetings."],
      ["Where do the results come from?", "From everyone who answered that question on this page. Only the totals are kept."],
      ["Is there a would you rather version?", "Yes. Tap Would you rather at the top of the game."]] },
  { s: "charades-generator", app: "charades", kind: "use", g: "party",
    title: "Charades Generator: Words to Act Out, Free",
    desc: "Free charades word generator with easy, medium and hard words to act out, a 60-second timer and a score for each round. Words don't repeat.",
    h1: "Charades generator",
    lead: "Easy, medium and hard words and phrases to act out. Play one word at a time, or start a 60-second round that counts what your team gets and passes. Words don't repeat until you've seen them all.",
    steps: [["Pick a level", "Easy works for kids. Hard has phrases like missing the bus."], ["Start a round", "You get 60 seconds. Tap Got it or Pass for each word."], ["Pass the phone", "Hide the word until the actor taps the card, so nobody peeks."]],
    ask: "Want your own words?", ph: "Make a charades game with our family's inside jokes, and two teams with scores.",
    faq: [["Is it good for kids?", "Yes. The easy list has animals and everyday actions that young kids can act out."],
      ["How many words are there?", "Thirty for each level, and they don't repeat until you've gone through the list."],
      ["Can I add my own words?", "Yes. Type them into the box below, and Novion builds a version with your list."]] },
  { s: "drawing-game-words", app: "drawing-words", kind: "use", g: "party",
    title: "Drawing Game Word Generator with a Timer",
    desc: "Random words to draw for Pictionary-style guessing games. Easy, medium and hard words, a 60-second timer and a score for each round.",
    h1: "Drawing game word generator",
    lead: "Random things to draw for guessing games, from sun and house to time machine and brain freeze. Pick a level, start a 60-second round, and count what your team guesses.",
    steps: [["Pick a level", "Easy words are objects. Hard ones are ideas you have to get creative with."], ["Start a round", "Draw on paper or a whiteboard while the timer runs."], ["Keep score", "Tap Got it when your team guesses, or Pass to skip."]],
    ask: "Want your own words?", ph: "Make a drawing game with holiday words and a shared canvas so we can all draw on our phones.",
    faq: [["What do I draw on?", "Paper, a whiteboard or another app. This page gives you the words, a timer and the score. For a canvas everyone shares, try Draw together online in the free tools."],
      ["Is it good for kids?", "Yes. The easy list is all simple objects."],
      ["Can I add my own words?", "Yes. Type them into the box below, and Novion builds your version."]] },
  { s: "random-team-generator", app: "team-generator", kind: "use", g: "random",
    title: "Random Team Generator: Split Names into Teams",
    desc: "Paste a list of names and split them into random teams or groups. Choose the number of teams or people per team, shuffle again and copy the result.",
    h1: "Random team generator",
    lead: "Paste names, choose how many teams or how many people per team, and get fair random teams or groups in one tap. Shuffle again if you like, then copy the teams to share.",
    steps: [["Add names", "One per line. Paste straight from a spreadsheet or a chat."], ["Choose the split", "Set the number of teams, or how many people go in each."], ["Make teams", "Shuffle again until you're happy, then copy the teams."]],
    ask: "Want your own version?", ph: "Balance the teams by skill level, and keep siblings on different teams.",
    faq: [["Is it random?", "Yes. Names are shuffled with secure random numbers, then dealt out so team sizes differ by one person at most."],
      ["Can I use it for classroom groups?", "Yes. Choose people per team to make groups of 3 or 4."],
      ["Is my list saved?", "It stays in this browser for next time. Nothing is sent anywhere."]] },
  { s: "bracket-generator", app: "bracket-maker", kind: "use", g: "events",
    title: "Bracket Generator: Free Tournament Bracket Maker",
    desc: "Make a single-elimination tournament bracket for up to 64 players or teams. Byes are added for you, and you tap winners to move them on.",
    h1: "Tournament bracket generator",
    lead: "Enter players or teams and get a single-elimination bracket with byes added automatically. Tap the winner of each match to move them on, all the way to the champion.",
    steps: [["Enter players", "Type up to 64 players or teams, one per line."], ["Make the bracket", "Seed them at random or in the order you typed. Byes fill the gaps."], ["Tap winners", "Each winner moves to the next round. Change a result, and the rounds after it update."]],
    ask: "Want your own version?", ph: "Make a bracket for our office ping pong tournament with a link everyone can follow live.",
    faq: [["How many players can it handle?", "From 2 to 64. The bracket fills to the next size up, and the top seeds get the byes."],
      ["What if I tap the wrong winner?", "Tap the other player. Anything later in the bracket that depended on that match is cleared."],
      ["Is the bracket saved?", "It stays in this browser, so you can close the page and come back."]] },
  { s: "tip-calculator", app: "bill-splitter", kind: "use", g: "money",
    title: "Tip Calculator: Tip, Total and Split",
    desc: "Free tip calculator. Enter the bill, pick a tip from 0 to 30% and see the tip, the total and what each person pays when you split it.",
    h1: "Tip calculator",
    lead: "Enter the bill and pick a tip percentage to see the tip and the total. Splitting it? Set the number of people and it shows each share, rounded up to whole dollars if you like.",
    steps: [["Enter the bill", "Type the amount from the receipt."], ["Pick the tip", "Slide anywhere from 0 to 30%."], ["Split it if you want", "Set how many people, then copy the summary."]],
    ask: "Want a different version?", ph: "Add a tax field and let me tip on the amount before tax.",
    faq: [["How much should I tip?", "It depends on where you are and the service. In the US, 15 to 20% is common at sit-down restaurants. The calculator goes from 0 to 30%, so you choose."],
      ["Is the tip worked out on the total with tax?", "On whatever amount you type in. To tip on the amount before tax, type that amount instead."],
      ["Is anything saved?", "No. The numbers stay on your device."]] }
];

const CSS = ".top nav a:not(.go):hover{color:var(--t)}@media(max-width:480px){.top nav{gap:12px}.top nav a:first-child{display:none}}.crumb{display:flex;gap:8px;flex-wrap:wrap;padding-top:22px;color:#7f97ad;font-size:14px}.crumb a{color:var(--m)}.crumb a:hover{color:var(--t)}.hd.t{padding-top:14px}.hd.t h1{font-size:clamp(32px,6.6vw,54px)}.hd.t p{max-width:720px}" +
  ".ex{margin:22px 0 0;padding:12px 14px;border:1px solid var(--l);border-left:3px solid var(--a);border-radius:12px;background:var(--p);color:var(--m);font-size:14.5px;max-width:860px}.fr{margin-top:14px;border:1px solid var(--l);border-radius:20px;overflow:hidden;background:#0b141b}.fr iframe{display:block;width:100%;height:min(78vh,760px);min-height:520px;border:0;background:#fff}" +
  ".row{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}.gh{display:inline-flex;align-items:center;min-height:42px;padding:0 18px;border:1px solid var(--l);border-radius:999px;color:var(--t);font:600 15px Inter,system-ui,sans-serif;background:none;cursor:pointer}.gh:hover{border-color:var(--a)}.msg{color:var(--m);font-size:14.5px;min-height:22px;margin-top:6px}" +
  ".how{display:grid;gap:12px;margin-top:16px}.how div{padding:16px;border:1px solid var(--l);border-radius:16px;background:var(--p)}.how b{display:block;margin-bottom:3px}.how span{color:var(--m);font-size:15px}.how i{font-style:normal;color:var(--a);font-weight:700;margin-right:6px}" +
  ".yo{margin-top:44px;padding:26px 20px;border:1px solid var(--l);border-radius:24px;background:radial-gradient(120% 140% at 100% 0,rgba(34,211,238,.16),transparent 55%),var(--p)}.yo h2{font-size:clamp(23px,4.6vw,32px)}.yo p{margin:8px 0 0;color:var(--m);max-width:640px}.yo form{display:grid;gap:12px;margin-top:16px;max-width:720px}.yo textarea{width:100%;min-height:96px;padding:13px 15px;border:1px solid var(--l);border-radius:14px;background:#000;color:var(--t);font:16px/1.45 Inter,system-ui,sans-serif;resize:vertical}.yo textarea::placeholder{color:#7f97ad}.yo .go{justify-self:start;min-height:48px}.yo small{color:#7f97ad;font-size:13.5px}.yo small a{color:var(--m);text-decoration:underline}" +
  ".faq{margin-top:14px;max-width:860px;border-top:1px solid var(--l)}.faq details{border-bottom:1px solid var(--l)}.faq summary{display:flex;justify-content:space-between;gap:16px;align-items:center;min-height:56px;padding:12px 2px;cursor:pointer;font-weight:600;list-style:none}.faq summary::-webkit-details-marker{display:none}.faq summary:after{content:'+';flex:none;color:var(--a);font-size:22px;line-height:1}.faq details[open] summary:after{content:'\\2212'}.faq p{margin:0 0 16px;color:var(--m);max-width:760px}" +
  ".tg{display:grid;gap:4px;margin-top:12px}.tc{display:grid;grid-template-columns:124px 1fr;gap:14px;align-items:center;padding:8px 0}.tc .pic{display:block;width:100%;aspect-ratio:1200/630;border-radius:12px;overflow:hidden;background:var(--p);border:1px solid var(--l)}.tc .pic img{display:block;width:100%;height:100%;object-fit:cover}.tc b{display:block;font-weight:600;line-height:1.3}.tc span span{display:block;color:var(--m);font-size:14px;line-height:1.4;margin-top:2px}.tc:hover b{color:var(--a)}" +
  "@media(min-width:760px){.how{grid-template-columns:repeat(3,1fr)}.yo{padding:36px 38px}.tg{grid-template-columns:repeat(3,1fr);gap:26px 20px;margin-top:18px}.tc{display:block;padding:0}.tc .pic{border-radius:16px;transition:border-color .18s}.tc:hover .pic{border-color:var(--a)}.tc>span:last-child{display:block;padding:11px 2px 0}}@media(max-width:759px){.fr{margin-left:-6px;margin-right:-6px}}";

// The examples' tokens and pictures, from what Explore already knows (cached there for a minute).
async function shelf(env) {
  const rows = await listed25(env), by = new Map(rows.map((r) => [r.slug, r]));
  const out = [];
  for (const t of TOOLS) { const r = by.get(t.app); if (r && /^[0-9a-f]{24}$/.test(r.token || "")) out.push(Object.assign({}, t, { token: r.token, img: r.img, appTitle: r.title })); }
  return out;
}
const tcard = (t) => "<a class=\"tc\" href=\"/tools/" + t.s + "\"><span class=\"pic\">" + (t.img ? "<img src=\"" + esc(t.img) + "\" alt=\"\" width=\"1200\" height=\"630\" loading=\"lazy\">" : "") + "</span><span><b>" + esc(t.h1) + "</b><span>" + esc(t.lead.split(/\.\s/)[0].replace(/\.$/, "")) + ".</span></span></a>";

function shell(o) {
  const html = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\"><title>" + esc(o.title) + "</title><meta name=\"description\" content=\"" + esc(o.desc) + "\"><link rel=\"canonical\" href=\"" + SITE22 + o.path + "\">" +
    "<meta property=\"og:type\" content=\"website\"><meta property=\"og:site_name\" content=\"Novion\"><meta property=\"og:title\" content=\"" + esc(o.title) + "\"><meta property=\"og:description\" content=\"" + esc(o.desc) + "\"><meta property=\"og:url\" content=\"" + SITE22 + o.path + "\"><meta property=\"og:image\" content=\"" + SITE22 + esc(o.img || "/og-v4.png") + "\"><meta name=\"twitter:card\" content=\"summary_large_image\"><meta name=\"theme-color\" content=\"#000000\"><link rel=\"icon\" href=\"/icon-192.png\">" +
    "<link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap\">" + (o.ld || "") + "<style>" + CSS25 + CSS + "</style></head><body>" +
    "<header class=\"w top\"><a class=\"br\" href=\"/\">" + ring25 + "Novion</a><nav><a href=\"/tools\">Free tools</a><a href=\"/explore\">Explore</a><a class=\"go\" href=\"/\">Build your own</a></nav></header><main class=\"w\">" + o.main + "</main>" +
    "<footer><div class=\"w\"><span>\u00a9 2026 CurrentFlo</span><a href=\"/tools\">Free tools</a><a href=\"/explore\">Explore</a><a href=\"/community\">Community</a><a href=\"/terms\">Terms</a><a href=\"/privacy\">Privacy</a><a href=\"mailto:help@novionai.currentflo.com\">Help</a></div></footer>" + (o.js ? "<script>" + o.js + "</script>" : "") + "</body></html>";
  return new Response(html, { status: o.status || 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300", "x-content-type-options": "nosniff", "x-frame-options": "SAMEORIGIN", "referrer-policy": "strict-origin-when-cross-origin" } });
}

function hubPage(list) {
  const groups = GROUPS.map((g) => [g, list.filter((t) => t.g === g[0])]).filter((x) => x[1].length);
  const main = "<div class=\"hd\"><h1>Free tools</h1><p>Sign-up sheets, calculators, quote pages and games that work on any phone. Use one as it is, or tell Novion what to change and get your own copy in a minute.</p></div>" +
    groups.map((x) => "<section><div class=\"sh\"><h2>" + esc(x[0][1]) + "</h2></div><p class=\"sd\">" + esc(x[0][2]) + "</p><div class=\"tg\">" + x[1].map(tcard).join("") + "</div></section>").join("") +
    "<div class=\"mk\"><h2>Need a tool that isn't here?</h2><p>Say what you want in plain words, and Novion builds it and puts it online. Free to try, no account needed.</p><form class=\"sf\" action=\"/\"><input name=\"prompt\" maxlength=\"400\" required placeholder=\"A sign-up sheet for my kid's soccer snack schedule\" aria-label=\"What do you want to build?\"><button class=\"go\">Build it</button></form></div>";
  const data = ld({ "@context": "https://schema.org", "@type": "CollectionPage", name: "Free tools from Novion", url: SITE22 + "/tools", mainEntity: { "@type": "ItemList", itemListElement: list.map((t, i) => ({ "@type": "ListItem", position: i + 1, url: SITE22 + "/tools/" + t.s, name: t.h1 })) } });
  return shell({ title: "Free Tools: Sign-Up Sheets, Calculators and Games", desc: "Free sign-up sheets, calculators, quote pages and games that work on any phone. Use one as it is, or tell Novion what to change and get your own.", path: "/tools", main, ld: data, img: list[0] && list[0].img });
}

function toolPage(t, list) {
  const make = t.kind === "make", here = SITE22 + "/tools/" + t.s, frame = "/p/" + t.token + "?embed=1";
  const near = list.filter((x) => x.s !== t.s && x.g === t.g).concat(list.filter((x) => x.s !== t.s && x.g !== t.g)).slice(0, 3);
  const main = "<nav class=\"crumb\" aria-label=\"Breadcrumb\"><a href=\"/tools\">Free tools</a><span aria-hidden=\"true\">/</span><span>" + esc(t.h1) + "</span></nav>" +
    "<div class=\"hd t\"><h1>" + esc(t.h1) + "</h1><p>" + esc(t.lead) + "</p></div>" +
    (make && t.note ? "<p class=\"ex\">" + esc(t.note) + "</p>" : "") +
    "<div class=\"fr\"><iframe src=\"" + frame + "\" title=\"" + esc(t.h1) + ", live\" allow=\"clipboard-write; fullscreen; autoplay\" loading=\"eager\"></iframe></div>" +
    "<div class=\"row\">" + (make ? "<a class=\"go\" href=\"#yours\">Make yours</a><a class=\"gh\" href=\"/a/" + esc(t.app) + "\">Open the example full screen</a>" : (t.full ? "<a class=\"go\" href=\"/a/" + esc(t.app) + "\">Play full screen</a>" : "<a class=\"go\" href=\"/a/" + esc(t.app) + "\">Open full screen</a>") + "<button class=\"gh\" id=\"shr\" type=\"button\">Share</button>") + "</div><div class=\"msg\" id=\"shm\" role=\"status\"></div>" +
    "<section><div class=\"sh\"><h2>" + (make ? "How to make yours" : "How it works") + "</h2></div><div class=\"how\">" + t.steps.map((s, i) => "<div><b><i>" + (i + 1) + "</i>" + esc(s[0]) + "</b><span>" + esc(s[1]) + "</span></div>").join("") + "</div></section>" +
    "<div class=\"yo\" id=\"yours\"><h2>" + esc(t.ask) + "</h2><p>" + (make ? "Say what yours is for. Novion copies this example into your own project and makes the changes, then you publish it and share the link." : "Say what you'd change. Novion copies this one into your own project and builds your version.") + "</p>" +
    "<form action=\"/\" method=\"get\"><input type=\"hidden\" name=\"remix\" value=\"" + esc(t.token) + "\"><textarea name=\"change\" maxlength=\"300\" required placeholder=\"" + esc(t.ph) + "\" aria-label=\"" + esc(t.ask) + "\"></textarea><button class=\"go\">" + (make ? "Make my copy" : "Build my version") + "</button><small>Free to try, no account needed. By starting you agree to the <a href=\"/terms\">Terms</a> and <a href=\"/privacy\">Privacy Policy</a>.</small></form></div>" +
    "<section><div class=\"sh\"><h2>Questions people ask</h2></div><div class=\"faq\">" + t.faq.map((q) => "<details><summary>" + esc(q[0]) + "</summary><p>" + esc(q[1]) + "</p></details>").join("") + "</div></section>" +
    "<section><div class=\"sh\"><h2>More free tools</h2><a href=\"/tools\">See all " + list.length + "</a></div><div class=\"tg\">" + near.map(tcard).join("") + "</div></section>" +
    "<p class=\"sd\" style=\"margin-top:40px\">Made with Novion. Comment on it or see what people built from it in the <a href=\"/community/p/" + esc(t.app) + "\" style=\"color:var(--a)\">Community</a>.</p>";
  const cat = t.g === "games" || t.g === "friends" || t.g === "party" ? "GameApplication" : t.g === "random" ? "UtilitiesApplication" : t.g === "business" || t.g === "events" ? "BusinessApplication" : t.g === "ai" && t.s === "ai-flashcard-maker" ? "EducationalApplication" : t.g === "money" ? "FinanceApplication" : "LifestyleApplication";
  const data = ld({ "@context": "https://schema.org", "@type": "WebApplication", name: t.h1, url: here, description: t.desc, image: t.img ? SITE22 + t.img : undefined, applicationCategory: cat, operatingSystem: "Any", browserRequirements: "Requires JavaScript", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } }) +
    ld({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Novion", item: SITE22 + "/" }, { "@type": "ListItem", position: 2, name: "Free tools", item: SITE22 + "/tools" }, { "@type": "ListItem", position: 3, name: t.h1, item: here }] }) +
    ld({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: t.faq.map((q) => ({ "@type": "Question", name: q[0], acceptedAnswer: { "@type": "Answer", text: q[1] } })) });
  const js = "var shr=document.getElementById('shr');if(shr)shr.onclick=function(){var u=" + JSON.stringify(here) + ",m=document.getElementById('shm');if(navigator.share){navigator.share({title:document.title,url:u}).catch(function(){})}else if(navigator.clipboard){navigator.clipboard.writeText(u).then(function(){m.textContent='Link copied.'},function(){m.textContent=u})}else{m.textContent=u}};";
  return shell({ title: t.title.length <= 52 ? t.title + " | Novion" : t.title, desc: t.desc, path: "/tools/" + t.s, main, ld: data, img: t.img, js });
}

// A view of a tools page, sent to PostHog from the server: no cookie, no IP, no person profile. Bots are skipped.
function count(req, url, slug, ctx) {
  const ua = req.headers.get("user-agent") || "";
  if (!ctx || !ua || BOT.test(ua) || req.method !== "GET") return;
  let ref = ""; try { const r = req.headers.get("referer"); if (r) { const h = new URL(r).hostname; ref = h === url.hostname ? "" : h; } } catch (e) {}
  const props = { tool: slug, ref: ref || "(direct)", utm_source: (url.searchParams.get("utm_source") || "").slice(0, 40) || undefined, mobile: /Mobi|Android|iPhone/i.test(ua), site: "app", $process_person_profile: false, $geoip_disable: true };
  ctx.waitUntil(fetch("https://us.i.posthog.com/i/v0/e/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ api_key: PH_KEY, event: "tool_page_viewed", distinct_id: "tools_" + crypto.randomUUID(), properties: props }) }).catch(() => {}));
}

export async function toolsRoutes(env, req, url, path, ctx) {
  const list = await shelf(env), slug = path.replace(/^\/tools\/?/, "").replace(/\/+$/, "").toLowerCase();
  if (!slug) { count(req, url, "(hub)", ctx); return hubPage(list); }
  const t = list.find((x) => x.s === slug);
  if (!t) return Response.redirect(url.origin + "/tools", 302);
  count(req, url, t.s, ctx);
  return toolPage(t, list);
}
// For the sitemap.
export async function toolsUrls(env) { return (await shelf(env)).map((t) => "/tools/" + t.s); }
export function indexNowFile() { return new Response(INDEXNOW_KEY, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" } }); }

// Cron: when the list of tool pages changes (or on the first run), tell IndexNow search engines once.
export async function toolsPing(env) {
  await run(env, "CREATE TABLE IF NOT EXISTS site_meta (k TEXT PRIMARY KEY, v TEXT, at INTEGER)");
  const urls = ["/tools"].concat(await toolsUrls(env)).concat(["/explore", "/community"]).map((p) => SITE22 + p);
  const h = b64url(await sha256(urls.join("\n"))).slice(0, 22), was = await one(env, "SELECT v, at FROM site_meta WHERE k = 'indexnow'");
  if (was && (was.v === h || now() - (was.at || 0) < 3600000)) return;
  await run(env, "INSERT INTO site_meta (k, v, at) VALUES ('indexnow', ?, ?) ON CONFLICT(k) DO UPDATE SET at = excluded.at", "pending", now());
  const host = new URL(SITE22).hostname;
  let r = null, why = "";
  try { r = await fetch("https://api.indexnow.org/indexnow", { method: "POST", redirect: "manual", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: SITE22 + "/" + INDEXNOW_KEY + ".txt", urlList: urls }) }); why = r.status + " " + (r.headers.get("location") || (await r.text()).replace(/\s+/g, " ").slice(0, 160)); } catch (e) { why = "threw " + String(e && e.message).slice(0, 160); }
  console.log("indexnow: " + why + " for " + urls.length + " urls");
  if (r && (r.status === 200 || r.status === 202)) await run(env, "UPDATE site_meta SET v = ?, at = ? WHERE k = 'indexnow'", h, now());
  else await run(env, "UPDATE site_meta SET v = ? WHERE k = 'indexnow'", "failed: " + why);
}
export { TOOLS as TOOLS28 };
