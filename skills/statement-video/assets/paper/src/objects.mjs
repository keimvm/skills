// 同じ人物、同じ番号札を、情景・図・結末で使う。寸法は各部品の原点から。
import { cream, gold, ink, red, mincho, sans, pose, rect, line, poly, oval, label, shape, gradient } from "./ink.mjs";

const coats = ["#326880", "#237368", "#6e3440"];
const edges = ["#84bde9", "#84d6c8", "#ffa97f"];
export const times = [5, 15, 40];

// 右向き。足元を軸にし、腕を脚と逆に振る。三人目のマフラーは向きを変えても赤い。
export function person(x, y, k, who, t, strides = 0, flip = false) {
  const coat = coats[who], rim = edges[who], step = Math.sin(strides);
  pose(x, y + 3 * k * step ** 2, flip ? -k : k, 0, () => {
    for (const side of [-1, 1]) pose(0, -106, 1, side * step * 24, () => {
      poly([-14,-6, 13,-6, 10,55, 8,95, 27,100, 27,106, -11,106, -15,49], ink, rim, 0.8);
      if (side > 0) poly([-8,0, 10,0, 8,57, 3,90, -2,61], "#31253d");
      line([7,57, 6,91, 21,99], rim, 1.4);
    });
    pose(0, -110, 1, -1.5 + Math.sin(t * 2.2) * 1.6, () => {
      poly([-26,-2, -26,-71, -17,-94, 1,-105, 21,-92, 26,-39, 36,14, -36,14], coat, rim, 1.3);
      poly([-18,-92, 1,-100, 22,-73, 17,-11, 29,13, -6,13, -24,-45], ink);
      poly([-14,-94, 1,-102, 18,-87, 20,-67], cream);
      poly([-2,-92, 13,-89, 17,-37, 11,-58], rim);
      poly([-12,-86, -14,-117, -22,-124, -16,-145, 3,-154, 19,-144, 21,-126,
        27,-117, 21,-115, 18,-101, 5,-101, 4,-88], "#813d2f", gold, 1.2);
      poly([-5,-144, 17,-141, 20,-126, 27,-117, 18,-118, 17,-106, 8,-104, -8,-125], "#e3a658");
      poly([19,-126, 27,-117, 14,-120, 4,-127], cream);
      poly([-17,-106, -23,-126, -20,-143, -7,-154, 10,-154, 24,-145, 17,-134, -2,-131,-6,-111], ink);
      line([-17,-141, -7,-151, 10,-152, 20,-145], rim, 1.8);
      line([6,-129, 21,-131], ink, 3);
      if (who === 0) {
        poly([-28,-140, -23,-162, 14,-165, 23,-143], ink, rim, 2);
        poly([-37,-138, 33,-147, 36,-143, -37,-134], ink, rim);
      }
      if (who === 1) {
        shape("M-14 -150 Q-33 -147 -26 -122 L-36 -88 L-10 -96 L-4 -132Z", ink, rim);
        oval(-23,-146,11,11,ink,rim);
      }
      if (who === 2) {
        const dy = 7 * Math.sin(t * 5);
        poly([10,-90, -17,-92, -51,-73, -91,-73+dy, -88,-62+dy, -51,-59, -13,-73], "#b52229", "#ff8760");
        poly([-22,-94, 7,-101, 24,-94, 17,-78, 28,-46, 15,-42, 2,-78, -21,-80], "#e42c26", "#ffad67");
        line([-17,-88, 8,-94, 18,-92], "#ffb678", 2);
      }
      pose(-12, -72, 1, -5 - 18 * step, () => {
        poly([-12,1, -7,-10, 8,-9, 11,3, 9,35, 14,70, -3,73, -12,40], coat, rim);
        poly([7,-6, 10,4, 7,33, 13,67, 4,69, -3,33], ink);
        poly([-4,72, 12,71, 12,84, 5,90, -1,88], "#efad6c", gold);
      });
    });
  }, k);
}

export function bread(which, x, y, k = 1) {
  pose(x, y, k, 0, () => {
    const crust = gradient(0, -52, 0, 50, "#fff3b6", "#e99336", "#8d341d");
    if (which === 0) {
      shape("M-77 9Q-67 -48 0 -48Q66 -48 77 9Q76 46 0 46Q-73 46 -77 9Z", crust, ink, 4);
      oval(0,-22,20,10,"#a64823");
      for (let i = 0; i < 16; i++) oval(Math.sin(i * 2) * 15, -22 + 6 * Math.cos(5 * i), 1.8, 2, ink);
    } else if (which === 1) {
      for (const s of [-1, 1]) pose(0, 0, s, 0, () => {
        shape("M25 18 Q57 -48 80 0 Q102 37 64 58 L67 32Z",crust,ink,3);
        shape("M29 19 Q19 -45 56 -30 L71 -13 L60 25Z",crust,ink,3);
        shape("M0 18 L-9 -43 Q13 -56 48 -32 L38 20Z",crust,ink,3);
        line([32,-32, 26,-9, 27,8], cream, 3);
      }, 1);
      shape("M-34 -44 Q-8 -63 34 -44 L18 17 Q0 23 -18 17Z", crust, ink, 3);
    } else {
      shape("M-76 -9 Q-93 -44 -52 -54 Q-16 -68 9 -48 Q44 -63 62 -46 Q86 -33 73 -4 L73 47 L-76 47Z", crust, ink, 4);
      shape("M-76 -5Q-83 -45 -47 -44 Q-16 -49 -12 -10 L-12 46 L-76 46Z", "#ffdf94", "#9e4522", 3);
      shape("M-19 -34 Q7 -14 44 -36 M-10 -9 Q17 8 48 -15", null, "#a45124", 3);
      for (let i = 0; i < 9; i++) oval(-65 + (i * 17) % 45, -24 + (i * 23) % 55, 1.4, 2, "#c48b49");
    }
  });
}

export function ticket(x, y, who, k, turn = 0, minutes = true) {
  pose(x, y, k, turn, () => {
    rect(-91,-113,198,246,"#130e1ba1");
    rect(-99,-123,198,246,cream);
    rect(-92,-116,184,232,null,ink,1.5);
    rect(-87,-111,174,41,coats[who]);
    label("No. 0" + (who + 1),0,-90,24,cream);
    bread(who,0,-16,0.74);
    for (let i = -80; i < 85; i += 14) rect(i,39,8,1.5,ink);
    if (minutes) label(times[who] + " 分",0,78,41,ink,mincho);
    else for (let i = 0; i < 27; i++) rect(-77 + i*5.8,57,1.2+(i*31%4),41,ink);
  });
}

export function clock(x, y, k, minute, angle = 0) {
  pose(x,y,k,angle,() => {
    oval(0,0,135,135,ink,gold,3);
    oval(0,0,124,124,cream,"#bb7941",5);
    for (let j = 0; j < 60; j++) pose(0,0,1,j * 6,() => rect(-1,-115,j%5 ? 1 : 3,j%5 ? 5 : 12,ink));
    for (let n = 1; n <= 12; n++) label(String(n),Math.sin(n*Math.PI/6)*87,-Math.cos(n*Math.PI/6)*87,19,ink,sans);
    pose(0,0,1,240 + minute * 0.5,()=>poly([-5,13, -5,-39, 0,-69, 5,-39, 5,13],ink));
    pose(0,0,1,minute * 6,()=>poly([-3,20, -3,-69, 0,-108, 3,-70, 3,20],red));
    oval(0,0,6,6,ink,gold,1.5);
  });
}
