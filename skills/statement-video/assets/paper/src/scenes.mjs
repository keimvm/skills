// 台本の view ごとに一つの仕事を持たせる。共通の部品は objects、同じ通りは street に集約。
import { cream, gold, red, ink, mincho, sans, begin, finish, gradient, glow, pose, line, poly, rect,
  shape, oval, label, ease } from "./ink.mjs";
import { clock, ticket, bread, times, person } from "./objects.mjs";
import { shop, poster, train } from "./street.mjs";
import { revealSeconds, views } from "./motion.mjs";

function pool(x=480,y=226) {
  rect(0,0,960,540,gradient(0,0,0,540,"#173646","#14222d",ink));
  rect(0,0,960,540,glow(x,y,590,"#619da9aa"));
}

function door({ chapter, t, progress }) {
  pool(269,226);
  const [number, title] = chapter.split(/[\s　]+(.+)/u);
  const d = ease(t/0.5), start = ease((t-0.2)/0.45);
  pose(235,235,0.72+progress*0.09,-9*progress,()=>{
    if (number === "第1章") {
      pose(0,-140,1,32*Math.sin(8*t)*Math.exp(-1.3*t),()=>{
        oval(0,0,24,24,ink,gold,9);
        oval(-28*Math.sin(11*t)*Math.exp(-t),256,38,38,gold,ink,7);
        shape("M-158 249 Q-141 232 -118 209 Q-99 182 -90 102 C-84 -14 84 -14 90 102 Q99 182 118 209 Q141 232 158 249 Z",
          gradient(-130,0,180,0,"#693526",gold,cream,"#b46e32","#75312b"),ink,7);
        line([-125,213,125,213],ink,6);
        line([-139,226,137,226],ink,4);
      });
    } else {
      for (const i of [-1,0,1]) {
        const angle = 19*i*d;
        ticket(86*i*d,i===0?39:0,1+i,1.1,angle,false);
      }
    }
  });
  line([433,253-135*d,433,253+135*d],gold,2);
  if (start > 0) pose(680+100*(1-start),248,start,0,()=>{
    if (title) label(number,0,-69,26,gold,mincho,390);
    label(title??chapter,0,18,57,cream,mincho,398);
  });
}

function oven({ t, progress }) {
  rect(0,0,960,540,gradient(0,0,0,540,"#281827","#863d28"));
  for (let j=0;j<7;j++) for (let i=-1;i<7;i++) rect(i*154+(j%2)*77,j*66,153,65,"#712d25",ink,4);
  const arch = "M114 410 L114 216 Q122 39 480 43 Q838 39 846 216 L846 410Z";
  shape(arch,gradient(0,30,0,410,ink,"#772426","#fc981f"),"#3c2124",45);
  shape(arch,null,gold,3);
  for (let j=1;j<14;j++) pose(116+j*52,387,0.9,0,()=>{
    const x = 25*Math.sin(t*5+j*17), h = 125+34*Math.sin(t*7+j*42);
    poly([-60,0,x-46,-83,x-8,-77,x,-h,47,-58,36,0],"#ffb639");
    poly([-32,0,x-10,-42,x-10,-74,26,0],"#fff0a1");
  });
  rect(0,0,960,540,glow(480,327,460,"#ffcf6b8e"));
  const d = ease(progress*1.35);
  pose(481,256+108*d,0.5+0.88*d,0,()=>{
    poly([-327,-10,-276,-72,276,-72,327,-10,29,2,29,357,-28,357,-28,0],"#bd6740",ink,6);
    poly([-318,0,-277,-25,277,-25,318,0,304,10,-310,10],gold,ink,3);
    bread(2,0,-134,2.16);
    for (let i=-1;i<=1;i++) {
      const y = (t*78+63*i+70)%113;
      pose(i*60,-230-y,1-y/114,Math.sin(t*3+i)*15,()=>{
        shape("M0 0Q-16 -15 2 -25T2 -50",null,"#ffe9ad95",6);
      });
    }
  });
}

function watch({ view, progress }) {
  pool();
  const wait = view === "watch", d = ease(progress*1.4);
  if (wait) {
    poly([140,571,318,255,439,225,599,113,841,426,802,540],"#732335",ink,7);
    poly([476,292,846,0,996,0,980,187,553,407],"#efa655",ink,7);
    poly([461,310,600,148,731,390,562,498],cream,ink,5);
    poly([294,37,362,-42,734,407,647,453],ink,gold,4);
  }
  clock(480,235,wait ? 1.28+progress*0.1 : 1.91-d*0.48,wait ? 27+3*d : 0,wait?-19:11-d*11);
}

function pastry({ view, t, progress }) {
  const index = ["bun","croissant","loaf"].indexOf(view);
  pool(333,216);
  const d = ease(t/0.56), minutes = times[index];
  clock(697,201,1.08,minutes*d);
  if (d > 0) label(minutes+" 分",697,399,57,cream,mincho);
  pose(303,235,0.8+0.24*d+0.05*progress,9-9*d,()=>{
    oval(0,99,213,73,ink,gold,2);
    oval(0,88,210,73,cream,"#ab5c3d",3);
    oval(0,87,190,58,null,"#954b32",4);
    oval(0,87,143,36,"#9b523a");
    bread(index,0,-3-143*(1-d),1.94);
  });
}

const gaveUp = 30;
function mean(minutes) {
  const sec = Math.round(60*minutes.reduce((a,b) => a+b,0)/minutes.length);
  return Math.floor(sec/60)+" 分"+(sec%60 ? " "+sec%60+" 秒" : "");
}
const corrected = [times[0],times[1],gaveUp];
function ledger({ t, view, beat }) {
  const missing = view === "two", recount = view === "all";
  const answer = mean(missing ? times.slice(0,2) : recount ? corrected : times);
  pool(463,108);
  label(missing ? "今朝の記録" : recount ? "帰った人も加えると" : "昨日の記録",480,47,32,cream,mincho);
  for (const i of [0,1,2]) {
    const x = 231+i*249, y = 213;
    if ((missing || recount) && i===2) {
      // 三枚目の札はレジを一度も通らない。数字をいったん足してから消さない。
      rect(x-99,y-123,198,246,"#0f172562","#bb9f77",2);
      if (missing) {
        person(x,y+112,0.84,2,t);
        line([x-84,y+101,x+82,y-98],"#ff5342",6);
      } else {
        person(x,y+34,0.55,2,t,0,true);
        label(gaveUp+" 分",x,y+78,41,cream,mincho);
      }
    } else {
      const d = ease((t-i*0.27)/0.34);
      ticket(x,y-(1-d)*385,i,1,14*(1-d));
    }
  }
  const show = ease(beat/revealSeconds);
  if (show>0) pose(480,401,show,0,()=>{
    rect(-214,-40,428,81,red,gold,2);
    label("平均　"+answer,0,0,46,cream,mincho);
  });
}

function compare({ t, view }) {
  const lost = view === "lost";
  pool();
  label(lost ? "パンを買えずに帰った人" : "三人の平均待ち時間",480,63,38,cream,mincho);
  line([480,128,480,418],"#daa863",2);
  for (const i of [0,1]) {
    const x = 266+i*428;
    label(i?"今朝":"昨日",x,145,28,gold,mincho);
    for (const j of [0,1,2]) {
      const left = i && j===2, pos = x+104*(j-1);
      if (left) person(pos,306,0.46,2,t,0,true);
      else bread(j,pos,252,0.55);
    }
    const show = i?ease(t/revealSeconds):1;
    if (show>0) pose(x,377,show,0,()=>{
      rect(-165,-42,330,84,i?red:ink,gold,2);
      label(lost ? i+" 人" : mean(i?corrected:times),0,0,44,cream,mincho);
    });
  }
}

function register({ t, beat, progress }) {
  pool(650);
  const first = ease((t-(t-beat)*0.42)/revealSeconds), paid = ease(beat/revealSeconds);
  pose(650,269,0.93,0,()=>{
    rect(-141,-240,282,108,ink,gold,6);
    rect(-131,-230,262,88,null,"#8c5336",2);
    label("0"+(Number(first===1)+Number(paid===1)),-1,-186,64,gold,mincho);
    poly([-172,132,-164,-126,-112,-144,112,-144,164,-126,172,132],
      gradient(-163,0,163,0,"#723232",gold,"#e1a452","#612728"),ink,5);
    poly([-191,88,-154,-72,154,-72,191,88],ink,gold,3);
    for(let i=0;i<24;i++) {
      const x = (i%8)*39-137, y = Math.floor(i/8)*43-43;
      oval(x,y+8,15,13,"#603026",gold,1.5);
      oval(x,y+(i===10?7*paid:0),15,13,i===10?red:cream,ink,2);
    }
    rect(-206,86,412,92,"#702d29",ink,6);
    rect(-195,97,390,70,null,gold,2);
    rect(-46,121,92,18,ink,gold,2);
    rect(-175,-116,130,29,ink,gold,2);
  });
  // 買った二人の札だけが読み取り口に届く。
  for (let i=0;i<2;i++) {
    const d = i ? paid : first;
    ticket(181+i*129+167*d,251+32*i+8*Math.sin(4*progress+i)-65*d,i,1.13,-13+16*i+(i?-20:0)*d,false);
  }
  if (paid>0 && paid<1) line([562,171,370,356-147*paid],"#ff4827",6);
}

function coupon({ progress }) {
  pool();
  pose(487,220,1.06+0.12*progress,-12+progress*10,()=>{
    rect(-240,-380,502,735,"#0f0b1589");
    rect(-253,-380,502,721,cream);
    for(let i=0;i<26;i++) poly([-253+i*19.3,340,-233.5+i*19.3,340,-242+i*19.3,354],cream);
    rect(-225,-117,450,300,null,red,4);
    rect(-216,-108,432,282,null,red,1);
    label("B O U L A N G E R I E",0,-166,22,ink,sans);
    bread(2,0,-37,0.79);
    label("割 引 券",0,86,72,red,mincho);
    for (let i=0;i<55;i++) rect(-164+i*6,221,1.5+(i*29%5),63,ink);
  });
}

const images = { door, shop, poster, oven, watch, pastry, ledger, register, compare, train, coupon };
for (const painter of Object.values(views)) {
  if (!Object.hasOwn(images, painter)) throw new Error("描画関数がありません " + painter);
}

function paint(canvas, state) {
  if (!Object.hasOwn(views, state.view)) throw new Error("未知の view " + state.view);
  begin(canvas);
  images[views[state.view]](state);
}

export function draw(canvas, state) {
  paint(canvas, state);
  if (state.credit && state.afterVoice > 0.12) {
    label(state.credit,480,398,23,cream,sans,812,ink);
  }
  finish(canvas, state.rows);
}

export function thumbnail(canvas, state, lines) {
  paint(canvas, state);
  rect(0,0,960,540,gradient(0,0,900,0,"#0b0b1bff","#100d22f5","#100d221c"));
  person(722,658,2.29,2,0,0,true);
  for (const i of [0,1]) label(lines[i],314,187+133*i,i===0?88:110,i===0?cream:gold,mincho,550,ink);
  finish(canvas, []);
}
