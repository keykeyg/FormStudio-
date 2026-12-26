/* Run with node tests/assistant.test.cjs. No npm packages are needed. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({window:{}});
for (const script of ['solid.js','assistant.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..',script),'utf8'),context);
}
const {parse} = context.window.FormAssistant;
const initial = Object.freeze({kind:'tag', width:60, height:25, depth:18, thickness:3, hole:5, label:'ABC'});
let cases = 0;
function check(prompt, expected, current = initial) {
  const result = parse(prompt, current);
  assert.equal(result.ok, !!expected, prompt + ' -> ' + JSON.stringify(result));
  assert.deepEqual({...result.patch}, expected || {}, prompt);
  assert.ok(typeof result.message === 'string' && result.message.length > 0);
  cases++;
}
[
 ['Make me a heart-shaped keychain with Emma written on it, 3 inches wide.',{kind:'heart', label:'EMMA', width:76.2}],
 ['A purple star keychain that says MIA, 3 inches wide',{kind:'star',color:'#8c79ef',label:'MIA',width:76.2}],
 ['A round keyring for Leo, 55 mm wide',{kind:'coin',label:'LEO',width:55}],
 ['a nameplate that says “ACE 7”, 10 cm wide',{kind:'plate',label:'ACE 7',width:100}],
 ['key chain for Ana',{kind:'tag',label:'ANA'}],
 ['teal star tag for my dog Duke',{kind:'star',label:'DUKE',color:'#21b6a0'}],
 ['Keyring in the shape of a heart',{kind:'heart'}],
 ['Bag tag with “E+K”, 3" wide 4mm thick',{kind:'tag',label:'E+K',width:76.2,thickness:4}],
 ['An 8 by 5 by 2 cm tray',{kind:'box',width:80,height:50,depth:20}],
 ['A 3 × 1 inch plaque',{kind:'plate',width:76.2,height:25.4}],
 ['heart with Emma and a 5 mm hole',{kind:'heart',label:'EMMA',hole:5}],
 ['round tag with a 4mm hole and the name Zoe',{kind:'coin',label:'ZOE',hole:4}],
 ['heart with Mae and no hole',{kind:'heart',label:'MAE',hole:0}],
 ['Put “STAR” on a keychain',{kind:'tag',label:'STAR'}],
 ['Write “Zoë” on a nameplate',{kind:'plate',label:'ZOE'}],
 ['a three-inch star keychain',{kind:'star',width:76.2}],
 ['an open box 80mm wide, 50mm long and 20mm high',{kind:'box',width:80,height:50,depth:20}],
 ['a tray 80x50x20 mm with 3 mm walls',{kind:'box',width:80,height:50,depth:20,thickness:3}],
 ['3½ inch sign',{kind:'plate',width:88.9}],
 ['2 1/2-inch heart for Sam',{kind:'heart',width:63.5,label:'SAM'}],
 ['2.5" star with “SKY” and a 5 mm hole',{kind:'star',width:63.5,label:'SKY',hole:5}],
 ['change the text to SKY',{label:'SKY'}],
 ['Change the name to STAR',{label:'STAR'}],
 ['Rename to LIV',{label:'LIV'}],
 ['“HELLO WORLD!”',{label:'HELLO WORLD!'}],
 ['remove the hole',{hole:0}],
 ['no text or hole',{label:'',hole:0}],
 ['make it 75mm wide and 3.5 mm thick',{width:75,thickness:3.5}],
 ['width 70 mm height 23 thickness 5',{width:70,height:23,thickness:5}],
 ['please make it smaller',{width:51}],
 ['make it thicker',{thickness:3.5}],
 ['make it thinner by 1 mm',{thickness:2}],
 ['make the hole 1 mm wider',{hole:6}],
 ['make the hole smaller',{hole:4.5}],
 ['double the thickness',{thickness:6}],
 ['4.5 mm keyring hole',{hole:4.5}],
 ['increase width by 5mm',{width:65}],
 ['set it 25% wider',{width:75}],
 ['20% smaller',{width:48}],
 ['change it to blue',{color:'#4784ef'}],
 ['make my keychain purple',{color:'#8c79ef'}],
 ['make it pink and thicker',{color:'#ed5889',thickness:3.5}],
 ['set color #cC2288',{color:'#cc2288'}],
 ['a 70mm wide nameplate with no hole',{kind:'plate',width:70,hole:0}],
 ['a nameplate 80 mm wide by 25 mm high',{kind:'plate',width:80,height:25}]
].forEach(([prompt,expected]) => check(prompt,expected));
for (const prompt of [
  '',null,'blah','a dragon figurine','build me a 50 mm puppy','a hexagon',
  'make me a dinosaur keyring','a star or heart','build an open tray with a 5 mm hole',
  'only 3mm thick no wait 5mm thick','make 0 mm wide','-8 mm wide','build it 3 feet wide',
  '1/0 inches wide','a star-shaped hole','a heart 50 mm tall','a 20 mm deep tag',
  'a keychain shaped like a diamond','nameplate with “abcdefghijklmnop”','label “<img>”',
  'box with a lid','2 holes','pink elephant','?'.repeat(513),'what time is it?'
]) check(prompt, null);
check('add a hole',{hole:4.5}, {...initial,hole:0});
check('make the tray 2mm deeper',{kind:'box',depth:24});
check('make it 20% smaller',{width:60}, {...initial,width:75});
console.log(cases+' assistant cases passed.');
