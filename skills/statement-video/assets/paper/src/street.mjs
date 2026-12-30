// 店、行列、帰り道には同じ窓と扉を置く。人が去ると足元の光だけ残る。
import { g, ink, cream, gold, red, mincho, sans, pose, shape, rect, poly, line, oval, gradient, glow, label, ease } from "./ink.mjs";
import { person, bread, clock } from "./objects.mjs";
import { actions } from "./motion.mjs";

function street(t) {
  rect(-220,-160,1540,700,gradient(0,0,0,450,"#2d3452","#67a0a0","#ffc27a"));
  oval(180,222,90,90,"#ffe7a4");
  for (let j = -4; j < 7; j++) {
    const x = j*94, y = 186 + Math.sin(j*35)*53;
    poly([x,450, x,y, x+35,y-29, x+88,y-16, x+88,450], "#446377");
    for (let i=0; i<3; i++) rect(x+9+i*23,y+9,16,25,"#faad6c");
  }
  // 架線と高架を手前の店から離す。
  for (let j = -1; j < 3; j++) {
    const x = j*253;
    line([x,382, x,106, x+65,106], "#22233a", 5);
    shape("M"+x+" 74 q130 81 253 0", null, ink, 2);
  }
  pose(-90 + (t*145)%1200,256,1,0,() => {
    for (let j=-2; j<1; j++) {
      const x = j*232;
      rect(x,-70,226,65,"#dfd7b1",ink,2);
      rect(x,-24,226,9,red);
      for (let i=0; i<8; i++) rect(x+7+i*27,-57,20,22,ink);
    }
  });
  rect(-220,250,1280,110,ink);
  for (let j=-2; j<5; j++) oval(22+j*147,350,60,75,"#466477");
  rect(-220,342,1560,288,gradient(0,342,0,540,"#856069","#1b1c36"));
  for (let j=-5;j<12;j++) line([500+j*80,342,500+j*156,577],"#392032",3);
  for (const y of [345,357,386,438,522]) line([-200,y,1210,y],"#302137",4);
}

function facade(t) {
  rect(301,-125,868,476,"#5a302c",ink,10);
  rect(330,-6,785,353,"#183b43",ink,3);
  rect(367,88,331,213,gradient(0,90,0,310,"#743024","#ffc575","#fff5b0"),gold,4);
  rect(752,91,174,257,"#173440",gold,4);
  rect(768,106,142,165,"#f9bc6f",ink,3);
  rect(772,290,134,44,null,"#527975",4);
  oval(896,242,6,6,gold);
  for (let i=0;i<3;i++) {
    bread(i,420+i*109,204,0.48);
    bread(2-i,420+i*109,269,0.56);
  }
  for (const y of [230,299]) rect(367,y,332,7,"#67272a",ink,2);
  poly([385,294,489,92,559,92,455,294],"#fff4cb41");
  rect(526,86,9,216,"#512b30");
  rect(356,305,350,14,ink,gold,2);
  rect(705,77,30,270,"#214750",ink,4);
  rect(715,100,6,240,"#69827c");
  rect(291,340,854,15,"#1c1726","#a1744b",2);
  poly([365,354,686,354,506,528,-114,528],"#ffb35741");
  poly([765,354,910,354,789,518,415,518],"#ffb35755");
  // ここではまだ貼り紙の数字を読ませない。昨日の行列にも同じ扉を使う。
  pose(836,192,1,-3,() => {
    rect(-50,-57,100,119,cream,ink,2);
    rect(-40,-48,80,4,red);
    bread(1,0,-18,0.34);
    label("OPEN",0,24,23,red,mincho);
  });
  for (let i=0; i<12; i++) {
    const x = 280+i*66, top = 321+i*61, drop = Math.sin(t*2.6+i*0.65)*2;
    const c = i%2 ? "#ad3523" : "#ffe2a4", d = i%2 ? "#802024" : "#e3a85f";
    poly([top,57, top+62,57, x+67,122+drop, x,122+drop],c,ink,1);
    oval(x+33,126+drop,33,22,d,ink,2);
    rect(x,118+drop,66,10,d);
  }
  rect(335,-8,630,71,ink,gold,3);
  label("B O U L A N G E R I E",655,28,23,gold,mincho);
  rect(167,61,140,9,ink);
  rect(188,70,5,40,ink);
  rect(267,70,5,40,ink);
  pose(229,103,1,2*Math.sin(2*t),()=>{
    rect(-75,0,150,65,"#153542",gold,3);
    label("←  駅",0,31,31,cream,sans);
  });
  rect(200,-100,980,563,glow(552,232,337,"#ffb95241"));
}

export function shop(s) {
  const { view, t, progress, beat } = s;
  const wide = view === "store", gone = view === "empty", leaving = view === "platform";
  const walk = leaving ? ease(beat / actions.platform) : 0;
  const scale = wide ? 0.95 + 0.2*progress : leaving ? 1.32-0.38*walk : 1.04+progress*0.1;
  const x = wide ? 498+201*progress : leaving ? 420 - 105*walk : gone ? 498 - progress*104 : 531;
  const y = wide ? 208 : leaving ? 279 : 255;
  pose(480 - x*scale,220 - y*scale,scale,0,() => {
    street(t);
    facade(t);
    if (wide) {
      for (const i of [0,1]) person(-55+i*144+120*t,414+i*38,0.88+0.35*i,i,t,t*7+i);
    } else if (gone) {
      for (let i=0;i<7;i++) pose(407-i*53,411+(i%2)*15,ease(4*t-i*0.9),-13,()=>{
        oval(0,0,16,5,"#291624");
        oval(25,0,6,5,"#291624");
      });
    } else if (leaving) {
      const x = 409-474*walk;
      oval(x-29,426,110,10,"#140d24aa");
      person(x,424,1.17,2,t,21*walk,beat>0);
      if (beat < 0) clock(572,207,0.49,30,0);
    } else {
      for (let i=0; i<3; i++) {
        const d = ease((t-0.34*i)/1.24);
        const x = 802-i*180-(1-d)*248;
        oval(x-39,409+i*8,113,10,"#150f29a8");
        person(x,409+i*8,1+i*0.063,i,t,4*Math.PI*d);
      }
    }
  });
}

export function poster({ progress, beat }) {
  rect(0,0,960,540,gradient(0,0,0,510,"#502231","#fbbf68"));
  for (let j=-1; j<6; j++) rect(j*194,0,22,540,"#20192b",gold,4);
  pose(484,239,1.03+0.07*progress,-3+progress,()=>{
    rect(-303,-180,634,410,"#200f1ca8");
    rect(-317,-198,634,410,cream);
    rect(-304,-185,608,383,null,"#ad683a",3);
    for (const x of [-239,239]) pose(x,-193,1,x/22,()=>rect(-46,-13,92,26,"#cdac79be"));
    for (const x of [-205,205]) line([x-60,0,x+60,0],"#ad683a",2);
    bread(1,0,0,0.55);
    label("お客様の待ち時間を",0,-74,50,ink,mincho);
    label("半分にしました",0,101,70,red,mincho);
    const d = ease(beat/actions.correction);
    if (d>0) pose(-219,-108,d,-4,()=>{
      label("パンを買えた",94,-37,35,red,mincho);
      line([-20,7,-7,-14,8,4],red,5);
      line([3,-14,194,-14],red,3);
    });
  });
}

// 窓の同じ人物に、いったん寄ってまた離れる。最後は列車ごと画面の外へ。
export function train({ t, view, progress, afterVoice }) {
  const last = view === "window";
  const exit = last ? ease((afterVoice+0.55)/1.85) : 0;
  const k = last ? 1.17-0.46*ease(progress*1.8) : 0.87+0.41*ease(progress);
  rect(0,0,960,540,gradient(0,0,0,530,"#253353","#ffab6e","#2d2436"));
  oval(541,287,124,124,"#ffd481");
  for (let i=0; i<16; i++) rect(i*72-65,283+Math.sin(i*13)*59,64,280,"#2c3547");
  const offset = (t*122)%77;
  for(let i=-4; i<17; i++) rect(77*i+offset,410,6,180,"#161827");
  rect(0,418,960,8,ink);
  pose(480-1550*exit,210+1.6*Math.sin(t*11),k,0,()=>{
    rect(-945,-295,2010,598,"#154d54",ink,12);
    rect(-945,-248,2010,17,"#ce9b4f");
    rect(-945,197,2010,22,gold);
    for (let i=-1;i<=1;i++) pose(i*698,0,1,0,()=>{
      rect(-307,-190,614,361,ink,gold,3);
      g.save();
      rect(-288,-172,576,325,gradient(0,-170,0,147,"#ffdea1","#da8249","#653249"));
      g.beginPath();
      g.rect(-288,-172,576,325);
      g.clip();
      for (let j=-2;j<=2;j++) rect(j*192+(t*166)%192-109,-186,11,380,"#5d3e49a1");
      rect(-290,23,580,161,"#713035",ink,9);
      person(33,375,1.91,i===0 ? 2 : i<0 ? 0 : 1,t,0,true);
      poly([-237,180,-66,-183,10,-183,-154,180],"#fffdea30");
      poly([-142,180,30,-183,79,-183,-92,180],"#fffdea30");
      g.restore();
    });
  });
  // 反対側へ流れる架線柱。
  rect((t*642)%1750-61,-20,43,600,"#161123");
}
