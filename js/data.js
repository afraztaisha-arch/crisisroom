/* CrisisRoom content: committees, marking criteria, levels, feedback advice and the crises.
   You can add your own crisis to the CRISES list by copying one block and changing the words. */
"use strict";

const FOUNDERS = [["Founder", "Ailul Islam Arnob"], ["Co-founder", "Ojayer Ibn Omar"]];

/* rule: majority, veto (a permanent member voting against blocks) or consensus (any vote against blocks) */
const COMMITTEES = [
  ["unsc", "unsc.", "UN Security Council", "veto"], ["disec", "disec.", "Disarmament and International Security", "majority"], ["nato", "nato.", "North Atlantic Council", "consensus"], ["iaea", "iaea.", "International Atomic Energy Agency", "majority"],
  ["ecofin", "ecofin.", "Economic and Financial Committee", "majority"], ["wto", "wto.", "World Trade Organization", "consensus"], ["g20", "g20.", "Group of Twenty", "consensus"], ["ecosoc", "ecosoc.", "Economic and Social Council", "majority"],
  ["unhrc", "unhrc.", "Human Rights Council", "majority"], ["sochum", "sochum.", "Social, Humanitarian and Cultural Committee", "majority"], ["unhcr", "unhcr.", "UN Refugee Agency", "majority"], ["who", "who.", "World Health Organization", "majority"],
  ["arab", "arab league.", "League of Arab States", "majority"], ["eu", "eu council.", "EU Foreign Affairs Council", "consensus"], ["aupsc", "au psc.", "AU Peace and Security Council", "majority"], ["asean", "asean.", "ASEAN", "consensus"],
  ["saarc", "saarc.", "SAARC", "consensus"], ["oic", "oic.", "Organisation of Islamic Cooperation", "majority"], ["cabinet", "cabinet.", "National crisis cabinet", "majority"], ["adhoc", "ad hoc.", "Ad hoc emergency council", "majority"], ["custom", "yours.", "Your own committee", "majority"]
].map(([id, short, name, rule]) => ({ id, short, name, rule }));

const RULES = {
  majority: "A paper passes with more votes for than against.",
  veto: "A paper needs more votes for than against, and China, France, Russia, the UK or the USA voting against blocks it.",
  consensus: "Consensus: one vote against blocks a paper."
};
const PERMANENT = /^(people'?s republic of china|china|france|russia|russian federation|united kingdom|uk|great britain|united states|united states of america|usa|us)$/i;

const LEVELS = {
  beginner: { label: "Beginner", speech: 120, minutes: 8, drift: 4, note: "2 minute speeches, sentence starters for delegates, one clear report each round." },
  medium: { label: "Medium", speech: 90, minutes: 6, drift: 6, note: "90 second speeches and an unconfirmed report that delegates must test." },
  expert: { label: "Expert", speech: 60, minutes: 5, drift: 8, note: "60 second speeches and one false report. Only the chair knows it is false." }
};

const RUBRIC = [
  { id: "response", name: "Crisis response", weight: 20, looks: "Acts on the newest update with relevant, original, workable solutions" },
  { id: "directives", name: "Directive writing", weight: 20, looks: "Writes and shapes papers that say who, what, how, when and with what means" },
  { id: "notes", name: "Secret notes and arc", weight: 15, looks: "Notes build one plan that fits the country's powers and aims" },
  { id: "debate", name: "Debate and persuasion", weight: 15, looks: "Moves the room, answers questions, builds on others" },
  { id: "diplomacy", name: "Diplomacy", weight: 15, looks: "Merges ideas, brings others in, stays respectful under pressure" },
  { id: "role", name: "Role and portfolio", weight: 10, looks: "Stays in character and protects the country's interests" },
  { id: "knowledge", name: "Knowledge and procedure", weight: 5, looks: "Accurate facts and law, procedure used to help the committee" }
];

/* advice for a mark of 1 or 2, of 3, and of 4 or 5 */
const TIPS = {
  response: ["Open with the newest update. Name one problem in it and one action that would deal with it this round.", "Your ideas fit the topic. Make them fit this moment: say what changes in the next 24 hours if the room follows you.", "You stayed on top of events. Next, plan one step ahead and name what you will do if your own action fails."],
  directives: ["Write one paper next time, even a short one. Give each line a doer, an action, money or equipment, and a deadline.", "Your paper had the idea. Tighten it: replace words such as 'support' with who does what, with what, by when.", "Your papers were usable as written. Add how success will be checked and what happens if a party refuses."],
  notes: ["Send the chair a private note: what your country wants, the step you will take, and how you will keep it quiet.", "Your notes had aims. Join them up so each note builds on the last, and say what you will trade to get there.", "Your plan hung together. Prepare a fallback and a way to reveal it at the best moment."],
  debate: ["Speak at least once a round. Use three parts: your view, one reason, what you want the room to do.", "You made your case. Answer the last speaker by name before adding your own point.", "You led the room. Ask sharper questions that force others to choose."],
  diplomacy: ["Pick one delegate who disagrees and offer them one thing they want in return for your main point.", "You worked with others. Bring two papers together and give credit to the people whose lines you keep.", "You built agreement well. Try to win over the hardest opponent early."],
  role: ["Before speaking, ask what your country gains or loses here, and say it from that point of view.", "Your country came through. Use its particular strengths, such as its money, ports, troops or friends.", "You stayed in character throughout. Keep protecting your interests even while compromising."],
  knowledge: ["Learn three motions and one fact about your country's link to the crisis before the next session.", "Your facts were sound. Add the legal basis or past example that supports your point.", "Your knowledge was strong. Use it to help newer delegates keep the debate moving."]
};

const STARTERS = ["The delegation of my country is concerned that", "We propose that within 24 hours", "We can support this paper if", "My country offers to"];

const P = (id, name, lat, lon, state) => ({ id, name, lat, lon, state });
const GA = (id, name, meaning) => ({ id, name, meaning });

/* Every event below is invented for practice. */
const CRISES = [
  {
    id: "cable", type: "Cyber", title: "The cables go dark", place: "Red Sea",
    places: [P("a", "Cable break", 15, 41.5, "critical"), P("b", "Djibouti", 11.6, 43.1, "tense"), P("c", "Jeddah", 21.5, 39.2, "calm"), P("d", "Mumbai", 19, 72.8, "tense")],
    gauges: [GA("net", "Connectivity", "Traffic getting through"), GA("trade", "Trade", "Payments and shipping"), GA("trust", "Trust", "States willing to share information"), GA("calm", "Public calm", "Order at home")],
    open: "Three undersea internet cables in the Red Sea have failed within one hour. Banks in several states report payments frozen. A repair ship needs a safe corridor, and nobody has yet said what cut the cables.",
    rounds: [
      { better: "A spare route through another cable is carrying a third of the traffic. Operators ask governments to agree which services go first.", worse: "A fourth cable is failing. Hospitals and ports are losing booking systems, and queues are forming at cash machines." },
      { better: "Divers report marks on one cable that could be an anchor. Two states offer escorts for the repair ship.", worse: "A state broadcaster blames sabotage and names a neighbour without evidence. That neighbour recalls its ambassador." },
      { better: "The repair ship is on station. Insurers will cover it only if the committee guarantees the corridor in writing.", worse: "An unidentified vessel is shadowing the repair ship. Its captain says he will leave at nightfall without protection." },
      { better: "Traffic is recovering. States now ask who should own and guard the next cable, and who pays for it.", worse: "Markets have closed early in two capitals. A leaked memo shows one government knew of the risk a month ago." }
    ],
    rumour: { medium: "An unconfirmed report says a cargo ship dragged its anchor across the area last night.", expert: "A widely shared video appears to show divers cutting a cable.", truth: "The video is old footage from a training exercise." },
    ask: ["Which services must come back first, and who decides?", "What evidence would you need before blaming anyone?", "Who will protect the repair ship, under whose command?", "Who pays for repairs and for the next cable?", "What should be public, and what stays private?"]
  },
  {
    id: "bank", type: "Economic", title: "The Harbourline freeze", place: "Singapore",
    places: [P("a", "Singapore", 1.35, 103.8, "critical"), P("b", "Dhaka", 23.8, 90.4, "tense"), P("c", "Jakarta", -6.2, 106.8, "tense"), P("d", "Dubai", 25.2, 55.3, "calm")],
    gauges: [GA("cash", "Liquidity", "Money banks can lend"), GA("jobs", "Jobs", "Firms still paying wages"), GA("trust", "Market trust", "Willingness to lend across borders"), GA("calm", "Public calm", "No runs on banks")],
    open: "Harbourline, an invented regional bank that handles trade credit for thousands of firms, has frozen withdrawals overnight. Importers cannot pay for food and fuel already at sea.",
    rounds: [
      { better: "A group of central banks is willing to lend for seven days if the committee agrees who takes losses first.", worse: "Runs have started at two other banks. Ships with rice and diesel are waiting outside ports for payment." },
      { better: "Auditors find the hole is smaller than feared. A rival bank offers to buy the healthy part at a low price.", worse: "Auditors find loans to companies that do not exist. Factory owners say wages will not be paid on Friday." },
      { better: "Small depositors are asking for a guarantee. Lenders want reforms before any new money.", worse: "Two states block money from leaving. Their neighbours threaten the same, and trade credit is drying up." },
      { better: "The rescue is nearly agreed. One state objects that its savers get less than others.", worse: "Food prices have jumped and protests are reported. A finance minister has resigned." }
    ],
    rumour: { medium: "An unconfirmed report says senior managers moved money out last week.", expert: "A message says a large state has already promised to cover every loss.", truth: "No state has promised anything. The message was forged to move share prices." },
    ask: ["Who takes the first loss: owners, lenders or depositors?", "How do you keep food and fuel moving this week?", "What conditions come with the money?", "How do you protect the poorest savers?", "What rule would stop this happening again?"]
  },
  {
    id: "cyclone", type: "Humanitarian", title: "Landfall", place: "Bay of Bengal",
    places: [P("a", "Coastal islands", 22, 90.6, "critical"), P("b", "Chattogram port", 22.3, 91.8, "critical"), P("c", "Kolkata", 22.6, 88.4, "tense"), P("d", "Yangon", 16.8, 96.2, "calm")],
    gauges: [GA("life", "Lives safe", "People reached in time"), GA("food", "Food and water", "Supplies reaching shelters"), GA("health", "Health", "Disease held back"), GA("coop", "Cooperation", "States working together")],
    open: "A severe cyclone has struck the coast. Hundreds of thousands are in shelters, drinking water is running out on the islands, and the main port is closed. Offers of help are arriving with conditions attached.",
    rounds: [
      { better: "Boats are reaching the islands. Relief agencies ask who will coordinate them so the same villages are not served twice.", worse: "A second surge has flooded shelters. Cases of diarrhoeal illness are rising and fuel for boats is short." },
      { better: "The port can open for small ships. Donors want proof that supplies reach the worst places.", worse: "A foreign navy ship has arrived without clearance. The government is divided over letting it land aid." },
      { better: "Families want to go home, but embankments are still broken. Engineers need money before the next high tide.", worse: "Videos of looted relief trucks are spreading. Two agencies have paused deliveries." },
      { better: "Attention is moving to rebuilding. A loan is offered, though some say the damage calls for grants.", worse: "The spring tide is two days away and three embankments are open. Thousands must move again." }
    ],
    rumour: { medium: "An unconfirmed report says a dam upstream may release water soon.", expert: "Posts claim the relief food is contaminated.", truth: "The food is safe. The claim came from a trader who wants to sell his own stock." },
    ask: ["Who is in charge of coordination, and how do others report to them?", "What can reach people in the next twelve hours?", "Under what rules may foreign forces help?", "How will you know aid reached the right people?", "Grants or loans, and who gives them?"]
  },
  {
    id: "source", type: "Security", title: "The missing source", place: "Central Asia",
    places: [P("a", "Theft site", 41.3, 69.3, "critical"), P("b", "Border crossing", 41.5, 68.3, "tense"), P("c", "Almaty", 43.2, 76.9, "calm"), P("d", "Caspian port", 43.6, 51.2, "calm")],
    gauges: [GA("secure", "Containment", "How well the material is being traced"), GA("safe", "Public safety", "People protected from harm"), GA("trust", "Trust", "Sharing of intelligence"), GA("calm", "Public calm", "No panic")],
    open: "A sealed radioactive source used in industry has been taken from a depot. Handled wrongly, it can badly injure people nearby. It may be moving towards a border, and the public has not been told.",
    rounds: [
      { better: "A border camera has a partial plate. The neighbouring state will search if it gets the full file.", worse: "A driver has been taken to hospital with burns. Journalists are asking questions and no one has briefed them." },
      { better: "Inspectors offer detection equipment. The host state wants to keep command of any search.", worse: "Two states accuse each other of letting the truck through, and both have closed crossings." },
      { better: "The truck is found empty. Trackers suggest the container was moved to a warehouse near a market.", worse: "A message demands money and threatens to open the container in a city." },
      { better: "The container is located and intact. States must decide who removes it and what happens to the suspects.", worse: "Crowds are fleeing one district on a false rumour of contamination. Roads needed by the search teams are blocked." }
    ],
    rumour: { medium: "An unconfirmed report says the thieves thought they were stealing scrap metal.", expert: "An intelligence note says the material has already crossed the sea.", truth: "The note is wrong: it confused two shipments. The source never reached the coast." },
    ask: ["What do you tell the public, and when?", "What will you share with your neighbour, and what will you hold back?", "Who leads the search on each side of the border?", "Would you negotiate? Why?", "What changes at depots from tomorrow?"]
  },
  {
    id: "flood", type: "Climate and disaster", title: "The lake above the valley", place: "Himalaya",
    places: [P("a", "Glacier lake", 28, 86.9, "critical"), P("b", "Valley towns", 27.3, 87.2, "tense"), P("c", "Kathmandu", 27.7, 85.3, "calm"), P("d", "River plain", 25.8, 87, "calm")],
    gauges: [GA("warn", "Warning", "People who know and can move"), GA("dam", "Dam safety", "Water held back"), GA("power", "Power supply", "Electricity across borders"), GA("coop", "Cooperation", "Data shared downstream")],
    open: "A lake fed by a melting glacier is close to bursting. Villages and two power stations lie below it, and farmland across the border lies further down. Sensors have stopped reporting.",
    rounds: [
      { better: "A helicopter survey confirms a crack in the natural dam. Engineers can pump water out if equipment arrives.", worse: "A small breach has swept away a bridge. One town is cut off and its warning sirens did not sound." },
      { better: "Downstream states ask for hourly data. The host asks for money and pumps in return.", worse: "A downstream state says it was warned too late and suspends talks on a water treaty." },
      { better: "Pumping has begun but heavy rain is forecast. Some villagers refuse to leave their animals.", worse: "Rain is filling the lake faster than it drains. A power station must be shut, darkening two cities." },
      { better: "The level is falling. States now debate a permanent warning system and who owns the data.", worse: "The dam is expected to fail tonight. Shelters are full and one road out remains." }
    ],
    rumour: { medium: "An unconfirmed report says an earth tremor was felt near the lake.", expert: "A broadcaster says the dam has already burst and the valley is lost.", truth: "It has not burst. The footage is from another country years ago." },
    ask: ["Who warns whom, and in what order?", "What can you send in the next six hours?", "What data will you share across the border?", "Who pays for people who cannot go back?", "What would a lasting warning system need?"]
  },
  {
    id: "pipeline", type: "Energy and resources", title: "Cold winter, broken line", place: "Mediterranean",
    places: [P("a", "Pipeline rupture", 34.5, 24, "critical"), P("b", "Athens", 38, 23.7, "tense"), P("c", "Cairo", 30, 31.2, "calm"), P("d", "Rome", 41.9, 12.5, "tense")],
    gauges: [GA("supply", "Gas supply", "Homes and industry supplied"), GA("price", "Price stability", "Bills people can pay"), GA("sea", "Marine safety", "Damage contained"), GA("unity", "Unity", "Buyers and sellers cooperating")],
    open: "A gas pipeline under the sea has ruptured in mid-winter. Power plants in several states have days of reserve, prices have doubled, and the cause is unknown.",
    rounds: [
      { better: "Tankers with liquefied gas can divert if buyers agree how to share the cargoes.", worse: "Hospitals are asked to switch to diesel. One state bans electricity exports to its neighbours." },
      { better: "Surveyors can reach the break next week. The companies disagree about who pays.", worse: "Gas is bubbling near a shipping lane. Two vessels have ignored the exclusion zone." },
      { better: "A supplier offers extra gas in return for a long contract that some states oppose.", worse: "Rolling blackouts have started. Protesters want price caps that sellers say will stop deliveries." },
      { better: "Repairs are funded. States debate reserves and alternative energy so one line cannot do this again.", worse: "A cold wave is forecast. A supplier says it will sell only to states that back its political demand." }
    ],
    rumour: { medium: "An unconfirmed report says maintenance on the line was delayed for two years.", expert: "Satellite pictures are said to show a submarine at the rupture site.", truth: "The pictures show a survey vessel on another date." },
    ask: ["Who gets the limited gas first?", "Would you cap prices? What happens to supply?", "Who investigates, and will you accept the result?", "What are you willing to give up for your neighbours?", "What is the plan for next winter?"]
  },
  {
    id: "outbreak", type: "Health", title: "Gate 14", place: "Doha",
    places: [P("a", "Transit hub", 25.3, 51.6, "critical"), P("b", "Manila", 14.6, 121, "tense"), P("c", "Nairobi", -1.3, 36.8, "calm"), P("d", "London", 51.5, -0.1, "calm")],
    gauges: [GA("contain", "Containment", "Spread held back"), GA("care", "Health care", "Hospitals coping"), GA("move", "Travel and trade", "Borders working"), GA("trust", "Public trust", "People follow advice")],
    open: "Several passengers from different flights have fallen ill with the same unexplained fever after passing through one airport. Thousands have already flown onwards. Laboratories need samples.",
    rounds: [
      { better: "Airlines can share passenger lists if privacy limits are agreed.", worse: "Cases are reported on three continents. Some states have stopped all flights without warning." },
      { better: "Scientists identify the likely cause. One state holds samples and wants a promise of fair access to any treatment.", worse: "A hospital says staff are sick and protective equipment is nearly gone." },
      { better: "A test is ready but supply is small. Richer states have placed large orders.", worse: "False cures are selling online and nationals of one region are being harassed abroad." },
      { better: "Cases are falling. States debate when to reopen and what to report next time.", worse: "Food imports are stuck at closed borders. A government says it will ignore travel advice." }
    ],
    rumour: { medium: "An unconfirmed report links the first cases to one shared meal.", expert: "A document claims the illness escaped from a research laboratory.", truth: "The document is forged. No evidence links any laboratory to the cases." },
    ask: ["What restrictions are justified, and when do they end?", "How will samples and benefits be shared?", "Who gets the first tests and why?", "How do you stop blame falling on a group of people?", "What must states report in future?"]
  },
  {
    id: "ship", type: "Diplomatic", title: "The Meridian", place: "Gulf of Guinea",
    places: [P("a", "Detained ship", 3, 5, "critical"), P("b", "Lagos", 6.5, 3.4, "tense"), P("c", "Accra", 5.6, -0.2, "calm"), P("d", "Douala", 4, 9.7, "calm")],
    gauges: [GA("crew", "Crew safety", "Those aboard unharmed"), GA("law", "Rule of law", "Action within the law"), GA("sea", "Sea lanes", "Shipping moving safely"), GA("unity", "Unity", "States acting together")],
    open: "An armed group has seized the Meridian, a research ship with a crew from six countries. It is anchored offshore. The group wants talks, and several states say they may act alone.",
    rounds: [
      { better: "The group allows one phone call. The crew are unhurt, and a mediator is offered.", worse: "A warship from one state is approaching without permission. The group threatens the crew." },
      { better: "The group will free two sick crew members for medicine and food.", worse: "Families are on television demanding action. Shipping firms are diverting around the whole coast." },
      { better: "A payment is being discussed privately by the ship's owner. Some states say it will invite more seizures.", worse: "A rescue plan has leaked to the press. The group has moved the crew below deck." },
      { better: "Release looks possible. Who prosecutes the group, and who patrols these waters now?", worse: "Shots were heard. The mediator says talks end at dawn unless the committee speaks with one voice." }
    ],
    rumour: { medium: "An unconfirmed report says one crew member has sent a coded message.", expert: "A news site says one of your own states is secretly paying the group.", truth: "The story is invented. The site was created two days ago." },
    ask: ["Who has the right to act in these waters?", "Would you pay? What follows if you do, or do not?", "Who speaks to the group?", "What would make force acceptable, if anything?", "How will this coast be patrolled afterwards?"]
  }
];

const TWISTS = [
  "A journalist has obtained a delegation's private instructions. The room learns that not everyone has been open.",
  "A key government falls. Its representative says earlier promises must be reviewed.",
  "A wealthy donor offers full funding, on condition that one country is left out of the plan.",
  "The secretariat reports that the last agreed measure has not been carried out by anyone.",
  "A court has issued an order that blocks one part of the committee's plan.",
  "Public protests break out in two capitals against foreign involvement.",
  "A second, smaller emergency starts nearby and draws away the same equipment and staff.",
  "A neighbouring state that was not consulted says it will not recognise any decision.",
  "Money promised last round arrives at half the expected amount.",
  "A video goes viral that contradicts the official account. Its source cannot be checked.",
  "Volunteers have acted on their own and made matters more complicated.",
  "A private company holds the data or equipment everyone needs, and names its price.",
  "Bad weather halts all movement for twelve hours.",
  "A delegation's head of government makes a public statement that goes further than its delegate has.",
  "Two states announce a side deal outside the committee.",
  "Communication with the affected area is lost.",
  "An international body asks the committee to hand it the lead.",
  "A senior official in charge of the response resigns, alleging pressure."
];
