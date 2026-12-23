// Alle fakta er hentet fra kragerup.dk (december 2026)
export const UI = {
 da:{ place:'Ruds Vedby · Vestsjælland', m_day:'Dag', m_golden:'Gylden time', m_evening:'Aften',
  h1:'Ni generationer.<br><em>Ét gods.</em>',
  intro:'Et 4-stjernet hotel, selskabs- og konferencested på Vestsjælland, med en historie der går tilbage til 1327. Drej modellen, zoom ind, og træd over den hvide bro.',
  start:'Begynd rundturen', call:'Ring 58 26 12 50',
  note:'Kragerupgaardsvej 33 · 4291 Ruds Vedby · info@kragerup.dk',
  hint:'Træk for at dreje · scroll for at zoome · klik på et nummer',
  loading:'Godset tegnes …', prev:'← Forrige', next:'Næste →', close:'Luk',
  plan:'Planlæg dit besøg', type:'Hvad drømmer I om?', guests:'Antal gæster', season:'Hvornår?',
  types:{stay:'Ophold',wedding:'Bryllup',conf:'Konference',gohigh:'Go High'},
  seasons:{spring:'Forår',summer:'Sommer',autumn:'Efterår',winter:'Vinter'},
  ours:'Vores forslag', show3d:'Vis i 3D', ask:'Send forespørgsel', photo:'Foto: kragerup.dk',
  contact:'Kragerup Gods · Kragerupgaardsvej 33, 4291 Ruds Vedby · (+45) 58 26 12 50 · info@kragerup.dk' },
 en:{ place:'Ruds Vedby · West Zealand', m_day:'Day', m_golden:'Golden hour', m_evening:'Evening',
  h1:'Nine generations.<br><em>One estate.</em>',
  intro:'A 4-star hotel, banquet and conference venue in West Zealand, Denmark, with a history going back to 1327. Turn the model, zoom in, and cross the white bridge.',
  start:'Begin the tour', call:'Call +45 58 26 12 50',
  note:'Kragerupgaardsvej 33 · 4291 Ruds Vedby, Denmark · info@kragerup.dk',
  hint:'Drag to turn · scroll to zoom · click a number',
  loading:'Drawing the estate …', prev:'← Previous', next:'Next →', close:'Close',
  plan:'Plan your visit', type:'What are you planning?', guests:'Number of guests', season:'When?',
  types:{stay:'Stay',wedding:'Wedding',conf:'Conference',gohigh:'Go High'},
  seasons:{spring:'Spring',summer:'Summer',autumn:'Autumn',winter:'Winter'},
  ours:'Our suggestion', show3d:'Show in 3D', ask:'Send an enquiry', photo:'Photo: kragerup.dk',
  contact:'Kragerup Gods · Kragerupgaardsvej 33, 4291 Ruds Vedby, Denmark · +45 58 26 12 50 · info@kragerup.dk' }
};

export const ZONES = [
 { id:1, img:'hotel.jpg', plan:'stay',
   da:{ name:'Hovedbygningen', title:'Hovedbygningen',
    lead:'Over den hvide bro og ind i gården. Den ældste del af huset, Hvælvingekælderen, er fra 1610. Midterhuset blev genopbygget i 1801, og sidefløjene kom til i 1838 og 1840 – årstallene står stadig i gavlene.',
    facts:[['Historien går tilbage til','1327'],['Ejet af Dinesen-slægten','9 generationer'],['Restaurant Blixen','i hovedbygningen siden 2015'],['Godsets ældste møbel','skabet i hallen, 1575'],['Certificering','Green Key siden 2015']],
    quote:['Jeg håber, at du vil nyde Kragerup Gods og føle dig hjemme i mine stuer.','Regitze Dinesen, godsejer og 9. generation'] },
   en:{ name:'The Manor House', title:'The Manor House',
    lead:'Across the white bridge and into the courtyard. The oldest part of the house, the vaulted cellar, dates from 1610. The central wing was rebuilt in 1801 and the side wings followed in 1838 and 1840 – the years are still on the gables.',
    facts:[['History dating back to','1327'],['Owned by the Dinesen family','9 generations'],['Restaurant Blixen','in the manor house since 2015'],['Oldest piece of furniture','the hall cabinet, 1575'],['Certification','Green Key since 2015']],
    quote:['I hope you will enjoy Kragerup Gods and feel at home in my rooms.','Regitze Dinesen, owner and 9th generation'] } },
 { id:2, img:'bryllup.jpg', plan:'wedding',
   da:{ name:'Fest & Bryllup', title:'Fest & bryllup',
    lead:'Bliv viet i parken, få taget billederne på den hvide bro og hold receptionen på terrassen. Godset har seks historiske selskabslokaler – fra den graciøse Spisestuen til Kviestalden med fritlagte bjælker og store lysekroner.',
    facts:[['Spisestuen','op til 30 gæster'],['Kornmagasinet','op til 48 gæster'],['Skovhytten','op til 72 gæster'],['Vognporten','op til 80 gæster'],['Kviestalden','op til 120 gæster'],['Overnatning','værelser med morgenmad kan tilkøbes']] },
   en:{ name:'Weddings & Banquets', title:'Weddings & banquets',
    lead:'Say your vows in the park, take the photos on the white bridge and hold the reception on the terrace. The estate has six historic banquet rooms – from the graceful Dining Room to Kviestalden with exposed beams and large chandeliers.',
    facts:[['Spisestuen (Dining Room)','up to 30 guests'],['Kornmagasinet (Granary)','up to 48 guests'],['Skovhytten (Forest Lodge)','up to 72 guests'],['Vognporten (Carriage House)','up to 80 guests'],['Kviestalden','up to 120 guests'],['Overnight stay','rooms with breakfast can be added']] } },
 { id:3, img:'om.jpg', plan:'conf',
   da:{ name:'Konference & Møder', title:'Konference & møder',
    lead:'10 konference- og mødelokaler i hovedbygningen, de gamle avlsbygninger og skoven – fra seks personer til 255. Skærme, mikrofoner, tablets og whiteboards er altid stillet til rådighed, og stuerne og naturen kan bruges som grupperum.',
    facts:[['Kviestalden · 365 m²','op til 255 personer'],['Vognporten · 303 m²','op til 150 personer'],['Skovhytten · 160 m²','op til 120 personer'],['Kornmagasinet · 135 m²','op til 80 personer'],['Forvalterboligen · 56 m²','op til 30 personer'],['Konferencekoordinator','Elsebeth Rygaard · 44 22 51 00']] },
   en:{ name:'Conferences & Meetings', title:'Conferences & meetings',
    lead:'10 conference and meeting rooms across the manor house, the old farm buildings and the forest – from six people to 255. Screens, microphones, tablets and whiteboards are always provided, and the lounges and the grounds can be used as breakout space.',
    facts:[['Kviestalden · 365 m²','up to 255 people'],['Vognporten · 303 m²','up to 150 people'],['Skovhytten · 160 m²','up to 120 people'],['Kornmagasinet · 135 m²','up to 80 people'],['Forvalterboligen · 56 m²','up to 30 people'],['Conference coordinator','Elsebeth Rygaard · +45 44 22 51 00']] } },
 { id:4, img:'vaerelse.jpg', plan:'stay',
   da:{ name:'Hotelværelser', title:'Hotelværelser',
    lead:'57 værelser fordelt på hovedbygningen og de istandsatte avlsbygninger. De 9 deluxeværelser i hovedbygningen er alle forskellige og opkaldt efter personer fra Kragerups historie – værelse 7 er Karen Blixens.',
    facts:[['Deluxe','hovedbygningen · king-size, flere med himmelseng'],['Superior','Herskabsstalden, Forvalterboligen, Mejeriet'],['Standard','Mejeriet, Forvalterboligen, Fodermesterboligen'],['Familie','to soveværelser en suite'],['Hotel','4 stjerner · adgang til velvære-områder']] },
   en:{ name:'Estate Hotel', title:'The estate hotel',
    lead:'57 rooms across the manor house and the restored farm buildings. The 9 deluxe rooms in the manor house are all different and named after people from Kragerup’s history – room 7 is Karen Blixen’s.',
    facts:[['Deluxe','manor house · king-size, several four-poster beds'],['Superior','Herskabsstalden, Forvalterboligen, Mejeriet'],['Standard','Mejeriet, Forvalterboligen, Fodermesterboligen'],['Family','two bedrooms en suite'],['Hotel','4 stars · access to wellness areas']] } },
 { id:5, img:'park.jpg', plan:'gohigh',
   da:{ name:'Parken & Go High', title:'Parken & Go High',
    lead:'I skoven åbnede Danmarks første klatrepark, Go High, i 2009 – og i 2019 Skandinaviens første trampolinpark, Go Bounce. Over 10 aktiviteter til lands, til vands og i luften. Bag træerne drejer godsets seks vindmøller.',
    facts:[['Go High','Danmarks første klatrepark, 2009'],['Go Bounce','Skandinaviens første trampolinpark, 2019'],['Sæson','lukket nov. 2026 – marts 2027'],['Sæsonåbning','lørdag 20. marts 2027, kl. 10–17'],['Uden for sæsonen','grupper på min. 10 er velkomne'],['Certificering','Green Attraction 2024']] },
   en:{ name:'Park & Go High', title:'The park & Go High',
    lead:'In the forest, Denmark’s first climbing park, Go High, opened in 2009 – followed in 2019 by Scandinavia’s first trampoline park, Go Bounce. More than 10 activities on land, on water and in the air. Behind the trees turn the estate’s six wind turbines.',
    facts:[['Go High','Denmark’s first climbing park, 2009'],['Go Bounce','Scandinavia’s first trampoline park, 2019'],['Season','closed Nov 2026 – Mar 2027'],['Season opening','Saturday 20 March 2027, 10:00–17:00'],['Off-season','groups of 10+ are welcome'],['Certification','Green Attraction 2024']] } }
];

// Anbefaling ud fra kragerup.dk's egne kapaciteter
export function recommend(type, n, season, L){
 const da = L==='da';
 const warm = season==='summer'||season==='spring';
 const closed = season==='winter';
 const mail = (to, subj) => 'mailto:'+to+'?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(da?('Hej Kragerup Gods,\n\nVi er '+n+' personer og overvejer '+subj.toLowerCase()+'. Kan I sende et forslag?\n\nVenlig hilsen\n'):('Hello Kragerup Gods,\n\nWe are '+n+' people and are considering '+subj.toLowerCase()+'. Could you send us a proposal?\n\nKind regards\n'));
 const sName = UI[L].seasons[season].toLowerCase();
 if(type==='stay'){
  if(n<=2) return {zone:4, title: da?'Deluxeværelse i hovedbygningen':'A deluxe room in the manor house',
    text: (da?'Et af de 9 deluxeværelser med stuk, høje paneler og flere med himmelseng. Kombinér med Romantisk godsophold (3 retter og overnatning) eller Gourmetophold (5 retter og vinmenu).':'One of the 9 deluxe rooms with stucco, high panelling and several four-poster beds. Pair it with the Romantic estate stay (3 courses and a night) or the Gourmet stay (5 courses and wine pairing).') + (closed?(da?' Om vinteren kan I også se programmet for dinnerkoncerter 2027.':' In winter, have a look at the 2027 dinner concert programme.'):''),
    mail: mail('info@kragerup.dk', da?'Godsophold for to, '+sName:'An estate stay for two, '+sName)};
  if(n<=5) return {zone:4, title: da?'Familieværelset':'The family room',
    text: (da?'To soveværelser en suite – en dobbeltseng og to enkeltsenge – og badeværelse med både badekar og brus. ':'Two bedrooms en suite – a double and two singles – and a bathroom with both bath and shower. ') + (closed?(da?'Aktivitetsparken holder sæsonlukket indtil 20. marts 2027.':'The activity park is closed for the season until 20 March 2027.'):(da?'Kombinér med Eventyrlig familieferie og aktivitetsparken.':'Pair it with the family adventure stay and the activity park.')),
    mail: mail('info@kragerup.dk', da?'Familieophold, '+sName:'A family stay, '+sName)};
  return {zone:4, title: da?'Gruppeophold i avlsbygningerne':'A group stay in the farm buildings',
    text: da?'Superior- og standardværelser i Herskabsstalden, Mejeriet og Forvalterboligen – tæt på hovedbygningen. Godset har 57 værelser i alt; skriv til os, så samler vi jeres ophold.':'Superior and standard rooms in Herskabsstalden, Mejeriet and Forvalterboligen – close to the manor house. The estate has 57 rooms in total; write to us and we will put your stay together.',
    mail: mail('info@kragerup.dk', da?'Gruppeophold, '+sName:'A group stay, '+sName)};
 }
 if(type==='wedding'){
  const rooms=[[30,'Spisestuen'],[48,'Kornmagasinet'],[72,'Skovhytten'],[80,'Vognporten'],[120,'Kviestalden']];
  const r = rooms.find(x=>n<=x[0]);
  const out = warm ? (da?' I sommerhalvåret kan I blive viet i parken, tage billederne på den hvide bro og holde receptionen på terrassen.':' In the summer half of the year you can marry in the park, take the photos on the white bridge and hold the reception on the terrace.') : (da?' Om vinteren samles festen indendørs i de historiske sale.':' In winter the celebration moves indoors to the historic halls.');
  if(!r) return {zone:2, title: da?'Et stort selskab':'A large celebration', text:(da?'Over 120 gæster til middag skræddersyr vi sammen med jer – ring 58 26 12 50, så finder vi den rette løsning.':'For more than 120 dinner guests we tailor the set-up with you – call +45 58 26 12 50 and we will find the right solution.')+out, mail: mail('info@kragerup.dk', da?'Bryllup for '+n+' gæster, '+sName:'A wedding for '+n+' guests, '+sName)};
  return {zone:2, title: r[1], text:(da?r[1]+' har plads til '+r[0]+' gæster – et godt match til '+n+'.':r[1]+' seats up to '+r[0]+' guests – a good fit for '+n+'.')+out+(da?' Overnatning med morgenmad kan tilkøbes.':' Rooms with breakfast can be added.'), mail: mail('info@kragerup.dk', da?'Bryllup for '+n+' gæster, '+sName:'A wedding for '+n+' guests, '+sName)};
 }
 if(type==='conf'){
  const rooms=[[10,'Atelieret','67 m²'],[20,'Spisestuen','64 m²'],[30,'Forvalterboligen','56 m²'],[80,'Kornmagasinet','135 m²'],[120,'Skovhytten','160 m²'],[150,'Vognporten','303 m²'],[255,'Kviestalden','365 m²']];
  const r = rooms.find(x=>n<=x[0]);
  if(!r) return {zone:3, title: da?'Over 255 deltagere':'More than 255 delegates', text: da?'Det største lokale, Kviestalden, rummer 255 i biografopstilling. Kontakt konferencekoordinator Elsebeth Rygaard, så ser vi på mulighederne.':'The largest room, Kviestalden, seats 255 theatre-style. Contact conference coordinator Elsebeth Rygaard and we will look at the options.', mail: mail('konference@kragerup.dk', da?'Konference for '+n+' personer':'A conference for '+n+' people')};
  return {zone:3, title: r[1]+' · '+r[2], text:(da?'Plads til op til '+r[0]+' personer – passer til '+n+' deltagere. Teambuilding i aktivitetsparken kan lægges ind som en aktiv pause'+(closed?' (om vinteren for grupper på min. 10).':'.'):'Room for up to '+r[0]+' people – a fit for '+n+' delegates. Team building in the activity park can be added as an active break'+(closed?' (in winter for groups of 10+).':'.')), mail: mail('konference@kragerup.dk', da?'Konference for '+n+' personer, '+sName:'A conference for '+n+' people, '+sName)};
 }
 // gohigh
 if(closed && n<10) return {zone:5, title: da?'Sæsonen åbner 20. marts 2027':'The season opens 20 March 2027', text: da?'Aktivitetsparken holder sæsonlukket november 2026 – marts 2027. Sæsonåbningen er lørdag 20. marts kl. 10–17.':'The activity park is closed November 2026 – March 2027. The season opens on Saturday 20 March, 10:00–17:00.', mail: mail('info@kragerup.dk', da?'Go High i foråret':'Go High in spring')};
 if(n>=10) return {zone:5, title: da?'Firmadag eller teambuilding':'A company day or team building', text:(da?'Instruktørerne tilpasser programmet til jeres gruppe – til lands, til vands og i luften, med mad i det fri.':'The instructors tailor the programme to your group – on land, on water and in the air, with food outdoors.')+(closed?(da?' Uden for sæsonen byder vi grupper på min. 10 velkommen til de aktiviteter, der er mulige for årstiden.':' Off-season, groups of 10+ are welcome for the activities the season allows.'):''), mail: mail('info@kragerup.dk', da?'Gruppe på '+n+' i aktivitetsparken, '+sName:'A group of '+n+' in the activity park, '+sName)};
 return {zone:5, title: da?'Go High & Go Bounce':'Go High & Go Bounce', text: da?'Klatring i trætoppene og trampoliner i skoven, med frisklavet pizza i parken. Sidste Go High-instruktion er kl. 13, når parken lukker kl. 17.':'Climbing in the treetops and trampolines in the forest, with fresh pizza in the park. The last Go High briefing is at 13:00 when the park closes at 17:00.', mail: mail('info@kragerup.dk', da?'Besøg i aktivitetsparken':'A visit to the activity park')};
}
