// seeded demo target, do not use in production
/* eslint-disable */
var x = 1; 
if (x == "1") { // S1125 / loose equality
  console.log("match");
}

function oops() {
  throw new Error("something"); // S112
}

let unusedVar = 42;
let parsed = parseInt("123");
let decisionNeeded = true;
let complexVal = (a) => (b ? (c ? 1 : 2) : 3);
function unusedParam(p1, p2) {
  return p1;
}
const secretUrl = "http://localhost:8080/admin";

