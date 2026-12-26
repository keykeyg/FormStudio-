/* Form Studio Lite. Offline intent classifier and dimension parser.
   No model outputs are executed. The only result is a patch to known fields. */
(function (root) {
  'use strict';
  const fixtures = {
    heart: ['heart', 'heart shaped', 'heart keychain', 'heart pendant', 'heart charm', 'valentine heart', 'loveheart', 'love heart keychain'],
    star: ['star', 'star shaped', 'star keychain', 'star charm', 'star pendant', 'five point star', 'star charm'],
    coin: ['coin', 'round', 'circle', 'circular', 'round keychain', 'round tag', 'circle keychain', 'coin keychain', 'disk', 'disc', 'medallion', 'token', 'round pendant'],
    tag: ['keychain', 'keychain', 'keychain', 'tag', 'tag', 'keychain tag', 'rectangular keychain', 'rectangular tag', 'rectangle', 'rounded rectangle', 'bag tag', 'luggage tag', 'dog tag', 'name tag', 'pet tag', 'charm'],
    plate: ['nameplate', 'nameplate', 'plate', 'name sign', 'sign', 'desktop sign', 'desk sign', 'desk plaque', 'plaque', 'door sign', 'desk nameplate', 'table sign'],
    box: ['box', 'box', 'open box', 'tray', 'tray', 'open tray', 'trinket tray', 'catchall', 'organizer', 'container', 'dish', 'bin', 'storage box']
  };
  const nouns = {heart:'Heart keyring', star:'Star keyring', coin:'Round keyring', tag:'Key tag', plate:'Nameplate', box:'Open tray'};
  const defaults = {kind:'heart', width:68, height:28, thickness:3.2, depth:18, hole:4.5};
  const colors = {
    red:'#e44b47', coral:'#ff785c', orange:'#f38a39', peach:'#f99379', yellow:'#f5bb46', gold:'#e8aa38',
    green:'#36a774', mint:'#55cfaf', teal:'#21b6a0', turquoise:'#19c2c3', aqua:'#23c5ce', cyan:'#30bddf',
    blue:'#4784ef', navy:'#29436e', sky:'#65b8f4', purple:'#8c79ef', violet:'#8353e4', lavender:'#b497f6',
    lilac:'#bd9bea', pink:'#ed5889', rose:'#ef6185', magenta:'#d84099', gray:'#929ba8', grey:'#929ba8',
    silver:'#bdc5cd', white:'#f8f5eb', cream:'#f5efe4', black:'#384554', brown:'#976443', lime:'#97d444'
  };
  const unit = '(?:millimet(?:er|re)s?|mm|centimet(?:er|re)s?|cm|inches|inch|in\\b|")';
  const num = '(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d*\\.\\d+|\\d+)';
  const words = s => s.toLowerCase().match(/[a-z]+/g) || [];
  const round = v => Math.round(v * 100) / 100;
  const fail = message => ({ok:false, message, patch:{}});
  const kinds = Object.keys(fixtures);

  // Fit one nearest-centroid classifier from the short examples above. The
  // sparse TF-IDF vectors and their vocabulary never leave this page.
  function train() {
    const docs = kinds.map(key => fixtures[key].map(words));
    const vocab = new Map();
    for (const doc of docs) for (const token of new Set(doc.flat())) {
      vocab.set(token, (vocab.get(token) || 0) + 1);
    }
    function vector(tokens) {
      const v = new Map();
      for (const t of tokens) if (vocab.has(t)) v.set(t, (v.get(t) || 0) + 1);
      for (const [t,n] of v) v.set(t, Math.sqrt(n) * (1 + Math.log(kinds.length / vocab.get(t))));
      const norm = Math.hypot(...v.values()) || 1;
      for (const [t,n] of v) v.set(t, n / norm);
      return v;
    }
    const centroids = docs.map(rows => vector(rows.flat()));
    return function classify(s) {
      const query = vector(words(s));
      if (!query.size) return null;
      const scores = centroids.map((v,i) => {
        let score = 0;
        for (const [t,n] of query) score += n * (v.get(t) || 0);
        return {kind:kinds[i], score};
      }).sort((a,b) => b.score - a.score);
      if (scores[0].score - scores[1].score < 0.055) return 'unclear';
      return scores[0].kind;
    };
  }
  const classify = train();

  function measurement(text, suffix) {
    const [whole,frac] = text.trim().split(/\s+/);
    const part = s => {
      const [n,d=1] = s.split('/');
      return Number(n) / Number(d);
    };
    const value = part(whole) + (frac ? part(frac) : 0);
    return value * (/^(?:in|")/i.test(suffix) ? 25.4 : /^(?:cm|cent)/i.test(suffix) ? 10 : 1);
  }
  function takeLabel(source) {
    let label;
    let s = source.replace(/\b(?:no|without) (text|lettering|label|hole) (?:and|or) (text|lettering|label|hole)\b/gi,'no $1 and no $2').replace(/\b(?:no|without|remove|clear|delete|erase|take off)\s+(?:(?:the|any|my|its)\s+)?(?:text|name|caption|label|letters?|lettering|words?|writing|inscription)\b|\b(?:blank|unlabeled|unlabelled)\b/gi,
      () => { label=''; return ' '; });
    s = s.replace(/(?:^|[\s:=,])(?:"([^"]+)"|'([^']+)'(?=\s|[,.!?]|$))/g, (m,a,b) => {
      label = (a ?? b).trim();
      return ' ';
    });
    if (label === undefined) {
      const boundary = '(?=\\s*(?:[,;!?]|\\.\\s*$|$)|\\s+(?:on\\b|written\\b|printed\\b|embossed\\b|engraved\\b|raised\\b|in\\s+(?:[a-z]+\\s+)?(?:'+Object.keys(colors).join('|')+')\\b|(?:and\\s+)?(?:with|without|no|make|add|change|at|measuring|width|height|thickness|hole|that|about)\\b|(?:and\\s+)?(?:a\\s+)?'+num+'\\s*'+unit+'))';
      const tests = [
        /\b(?:with|put|print|write|add|says?|saying|reading|reads?|named)\s+(?:(?:my |the )?(?:name|words?|text)\s+)?(.+?)\s+(?:(?:written|printed|embossed|engraved|raised)\s+)?on\s+(?:it|top|the (?:front|top|side)|there|(?:a|an|the|my|this)\b)/i,
        new RegExp('\\b(?:(?:set|change|rename|update)\\s+(?:the\\s+)?(?:text|name|label|letters)\\s+(?:to|as)|(?:add|put|with|use|has|and)\\s+(?:(?:my|the)\\s+)?(?:name|words?|text|label)|say(?:s|ing)?|read(?:s|ing)?|name it|named|called|label(?:ed|led)\\s+(?:as\\s+)?|write|spell|print the word|inscribed with|rename to|engrave|put|text|label)\\b\\s*[:=]?\\s*([A-Za-z0-9][^,;]*?)'+boundary,'i'),
        new RegExp('\\b(?:with|for)\\s+(?!(?:a|an|the|my(?! (?:dog|pet|friend|daughter|son|sister|brother|kid) )|your|our|no|some|one|two|larger|smaller|bigger|new|big|small|red|blue|black|pink|yellow|green|white|orange|purple|text|letters?|no|hole|rounded|raised|color|ring|diameter|width|height|depth|thickness|nameplate|keychain|printing)\\b)([A-Za-z][^,;]*?)'+boundary,'i'),
        /(?:^|[,;]\s*)([A-Za-z][^,;]*?)\s+(?:written|printed|embossed|engraved|raised)\s+on it\b/i,
        new RegExp('^(?:the )?(?:name|text|label) (?:is |to |should be )?([A-Za-z][^,;]*?)'+boundary,'i')
      ];
      for (const re of tests) {
        const m = s.match(re);
        if (!m) continue;
        const candidate = m[1].trim().replace(/\s+please$/i, '').replace(/^(?:my |our |the )?(?:dog|pet|friend|daughter|son|sister|brother|kid) /i, '');
        const explicit = /\b(?:name|text|label|say|saying|says|read|reads|reading|words?|write|called|named|spell)\b/i.test(m[0].slice(0,m[0].indexOf(m[1])));
        if ((!explicit && /^(?:a |an |the |this |it )/i.test(candidate)) || /^(?:only|please|on it|on top)$/i.test(candidate)) continue;
        if (!explicit && ( /^(?:heart|star|coin|tray|box|keychain|tag|plate|keyring|hole|label|wide|blank|text|name|only|sign|plaque)$/i.test(candidate) || /\b(?:mm|inches|wide|thick|high|hole|keychain|tray|box|nameplate)\b/i.test(candidate))) continue;
        label = candidate;
        s = s.slice(0,m.index) + ' ' + s.slice(m.index + m[0].length);
        break;
      }
    }
    return {label:label === undefined ? undefined : label.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').toUpperCase(), rest:s};
  }

  const fieldFor = (word,kind) => {
    if (/hole|loop|opening|bore/.test(word)) return 'hole';
    if (/thick|thin|base|wall/.test(word)) return 'thickness';
    if (/deep|depth|sides/.test(word)) return 'depth';
    if (/tall|high|height|short/.test(word)) return kind==='box' ? 'depth' : 'height';
    return 'width';
  };
  const attr = '(?:hole(?: diameter| size)?|loop|opening|bore|base thickness|wall thickness|walls?|sides|base|thickness|thick(?:er)?|thinn?er|deep(?:er)?|depth|height|high(?:er)?|tall(?:er)?|shorter|width|wide(?:r)?|length|long(?:er)?|diameter|across|large(?:r)?|bigger|smaller|size|narrower)';
  const before = new RegExp('\\b('+attr+')\\s*(?:of|is|to|by|=|at|:|about|around|to be)?\\s*$');
  const after = new RegExp('^\\s*(?:in\\s+)?(?:a\\s+)?('+attr+')\\b');
  const decrease = /smaller|thinner|shorter|narrower|reduce|decrease|shrink|subtract/;
  const comparative = /thicker|thinner|deeper|higher|taller|shorter|wider|longer|larger|bigger|smaller|narrower/;
  function parse(prompt,current) {
    if (typeof prompt !== 'string' || !prompt.trim()) return fail('Describe a shape or a change to the current design.');
    if (prompt.length>512) return fail('Try a shorter description with one shape, its label and sizes.');
    const base = Object.assign({},defaults,current || {});
    const patch = {};
    const raw = prompt.trim().replace(/[”“″]/g,'"').replace(/[‘’]/g,"'").replace(/×/g,'x')
      .replace(/½/g,' 1/2').replace(/¼/g,' 1/4').replace(/¾/g,' 3/4').replace(/⅛/g,' 1/8')
      .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve)-(?=inch|mm|cm)/gi,'$1 ')
      .replace(/\s+/g,' ');
    const unsupported='Choose a heart, star, round keyring, key tag, nameplate or open tray. I can also change lettering and sizes.';
    const {label,rest} = takeLabel(raw);
    if (/\b(?:star|heart|box|triangle)(?:[ -]shaped?)?\s+(?:hole|cutout)\b/i.test(rest)) return fail('Only a circular keyring hole is available. Try “5 mm hole”.');
    if (label !== undefined) {
      if (label.length>14 || /[^A-Z0-9 !+.'&-]/.test(label)) return fail("Use up to 14 characters for lettering. Try A–Z, 0–9, spaces, ! + - . & or '.");
      patch.label=label;
    }
    let s=rest.toLowerCase()
      .replace(/\bshaped? (?:like|of) (?:a |an )?(heart|star|coin|tag|nameplate|circle|box|tray|rectangle)\b/g,'$1')
      .replace(/\b(heart|star|coin|tag|nameplate|circle|box|tray|rectangle)[ -]shaped?\b/g,'$1')
      .replace(/\b(?:make )?(?:it )?(?:more|extra) thick\b/g,'thicker').replace(/\bless thick\b/g,'thinner').replace(/\bkey[ -]?(?:rings?|chains?|fobs?)\b/g,'keychain')
      .replace(/\bname[ -]plates?\b/g,'nameplate').replace(/\bname[ -]?tags?\b/g,'name tag')
      .replace(/\bcatch[ -]all\b/g,'catchall')
      .replace(/\b(heart|star|coin|tray|tag|nameplate|keychain)s\b/g,'$1')
      .replace(/\b(?:keychain|ring|hanging|key) (?:hole|loop)\b/g,'hole').replace(/\bbox(?:es)?\b/g,'box').replace(/\bround(?:ed)? (?:the )?corners?\b/g,' ')
      .replace(/\bround(?:ed)? (?:rectangle|rectangular)\b/g,'rectangular')
      .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|half an)\s+(?=inch|cm\b|mm\b|centimet|millimet)/g,
        (_,n) => ({one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,twelve:12,'half an':0.5})[n]+' ')
      .replace(/(\d)\s*-(?=inches?\b|inch\b|cm\b|mm\b)/g,'$1 ');
    if (/\b(?:not|don't|never|puppy|bone|dragon|unicorn|dinosaur|animal|horse|bird|figurine|sphere|cube|benchy|gear|screw|bracket|car|robot|toy|cat|sculpture|bust|vase|boat|castle|house|logo|triangle|hexagon|square|oval|photo|picture|image|svg|png|mesh|stl|3mf|magnet|lid|hinge|keycap|coaster|articulated|support|infill|filament|nozzle|gcode|hook|flower|butterfly|moon|skull|bunny|paw|rainbow|sun|mount|stand|shelf|ring holder)\b/.test(s) ||
       /\b(?:two|three|four|[2-9])\s+holes\b/.test(s) ||
       /\bshaped? (?:like|of)\b|\b[a-z]+[- ]shaped\b/.test(s)) {
      return fail(unsupported);
    }
    let intentText=s.replace(/\b(?:round|circular|circle|keychain)\s+(?:ring\s+)?(?:hole|opening|loop)\b/g,' ')
      .replace(/\b(?:name|desk|door|desktop|table|storage|pet|dog|luggage|bag|open|five|point|trinket|love|rounded|shaped)\b(?!\s+(?:plate|sign|tag|plaque|nameplate|heart|tray|box|rectangle|keychain)\b)/g,' ')
      .replace(/\b(?:a|the) keychain hole\b/g,' ');
    if (!['plate','box'].includes(base.kind)) intentText=intentText.replace(/\b(?:this|that|the|my|current) keychain\b/g,' ');
    const shaped = /\b(?:heart|star|coin|circle|round|circular|disk|disc|medallion|token|nameplate|sign|plate|plaque|tray|dish|box|container|bin|catchall|organizer)\b/.test(intentText);
    if (shaped) intentText=intentText.replace(/\b(?:keychain|tag|charm|pendant)\b/g,' ');
    // Distinguish a generic tag from the named keyring silhouettes.
    else intentText=intentText.replace(/\b(?:keychain|pendant|charm)\b/g,'keychain tag');
    const kind = classify(intentText);
    if (kind === 'unclear') return fail('Choose one shape at a time, such as a heart keyring or an open tray.');
    if (kind) patch.kind=kind;
    const target = kind || base.kind;
    if (kind && kind!==base.kind) Object.assign(base, typeof Solid!=='undefined' ? Solid.defaults(kind) : {...defaults, kind, hole:kind==='box'||kind==='plate'?0:4.5});
    s=s.replace(/#[0-9a-f]{6}\b|\b[a-z]+\b/g, word=>{
      const hex=word[0]==='#' ? word : Object.prototype.hasOwnProperty.call(colors,word) && colors[word];
      if (!hex) return word;
      patch.color=hex;
      return ' ';
    });
    if (!kind && !('label' in patch) && /\b(?:make|build|create|draw|model|print|design|want|need)\s+(?:(?:me|a|an|the|cute|little|new|simple|big|small)\s+)*(?!(?:me|a|an|the|it|this|that|my|its|to|hole|thickness|width|height|depth|size|color|colour|with|thicker|thinner|wider|narrower|larger|smaller|bigger|no|without|half|double|twice|about|around)\b)[a-z]+\b/.test(s)) {
      return fail('I can make a heart, star, round keyring, key tag, nameplate or open tray.');
    }
    if (patch.color && !kind && label===undefined &&
      s.replace(/\b(?:please|make|it|this|that|one|the|color|colour|in|a|and|set|turn|change|to|use|my|can|you|i|like|would|want|more|less|bright|dark|light|pastel|preview|now|paint|keychain|current)\b/g,'').match(/^[ .,!?]*[a-z]+[ .,!?]*$/) &&
      !/\b(?:smaller|bigger|larger|narrower|wider|thicker|thinner|deeper|taller|shorter|longer)\b/.test(s)) return fail(unsupported);
    const noHole = /\b(?:remove|delete|lose|without|no|skip|close|fill(?: in)?)\s+(?:(?:the|a|any|that|my|ring|keychain|hanging|key)\s+)*(?:hole|loop|opening)s?\b/;
    if (noHole.test(s)) { patch.hole=0; s=s.replace(noHole,' '); }
    else if (/\b(?:add|put|include|with|restore|give it)\s+(?:(?:the|a|ring|keychain|hanging|key|small|round)\s+)*(?:hole|loop|opening)\b/.test(s)) patch.hole = base.hole || 4.5;

    if (/(?:^|[\s:=])[-−]\s*\d|\d\s*(?:feet|ft|meters?|metres?|yards?|px|pounds?)\b|\d\s*'(?![a-z])/.test(s)) return fail('Enter positive measurements in mm, cm or inches.');
    const sets = new RegExp('('+num+')\\s*('+unit+')?\\s*(?:x|by)\\s*('+num+')\\s*('+unit+')?(?:\\s*(?:x|by)\\s*('+num+')\\s*('+unit+')?)?', 'g');
    s=s.replace(sets, (m,a,ua,b,ub,c,uc)=>{
      const u=uc||ub||ua||'mm';
      patch.width=measurement(a,ua||u);
      patch.height=measurement(b,ub||u);
      if (c) patch[target==='box'?'depth':'thickness']=measurement(c,uc||u);
      return ' ';
    });
    const scalar = new RegExp('('+num+')\\s*('+unit+'|%)?', 'g');
    const found = [...s.matchAll(scalar)];
    const hasEdit = /\b(?:it|this|width|height|depth|thick|thickness|thicker|thinner|tall|hole|loop|opening|wide|long|diameter|across|large|small|deep|high|size|wider|larger|shorter|longer|bigger|smaller|resize|scale|increase|decrease|reduce|shrink|narrower|taller)\b/.test(s);
    if (!kind && found.length && !hasEdit && /[a-z]/.test(s.replace(new RegExp(unit,'gi'),'').replace(/\b(?:to|make|please|set|at|about|now|change|by|and|me|a|the)\b/g,''))) {
      return fail('Tell me which dimension to change. Try “70 mm wide” or “4 mm thick”.');
    }
    for (let i=0;i<found.length;i++) {
      const m=found[i], u=m[2]||'mm';
      const left=s.slice(i?found[i-1].index+found[i-1][0].length:0,m.index).trimEnd();
      const right=s.slice(m.index+m[0].length,found[i+1]?.index).trimStart();
      const prefix=left.match(before)?.[1];
      const suffix=right.match(after)?.[1];
      const word=(i && suffix && /^(?:wide|long|high|tall|thick|deep|across|diameter)(?: by)?$/.test(left.trim()) ? suffix : prefix || suffix) || '';
      const key=target==='box' && /^(?:long|length)$/.test(word) && /\b(?:wide|width)\b/.test(s) ? 'height' : fieldFor(word,target);
      const delta=measurement(m[1],u);
      const operation=left.split(/\band\b|[,;]/).at(-1)+' '+(suffix||'');
      const relative=(comparative.test(word)||comparative.test(suffix || '')||/\bby$/.test(left) && !/^(?:wide|long|high|tall|thick|deep|across|diameter) by$/.test(left.trim())||/\b(?:increase|decrease|shrink|reduce|subtract)\b/.test(operation))&&!/\bto$/.test(left);
      const sign=decrease.test(operation)?-1:1;
      const start=Number(base[key]);
      if (!word && found.length>1 && (i>0 || !kind)) return fail('Name each dimension or use a size like 70 × 30 mm.');
      if (key in patch && key!=='hole') return fail('Use one measurement per dimension. Try “60 mm wide and 4 mm thick”.');
      if (u==='%') patch[key]=start*((relative?1:0)+sign*delta/100);
      else patch[key]=relative ? start+sign*delta : delta;
    }
    if (!found.length) {
      const rel = /\b(thicker|thinner|deeper|taller|shorter|wider|narrower|longer|larger|bigger|smaller|double|twice|halve|half|increase|decrease|reduce|shrink|enlarge)\b/g;
      for (const match of s.matchAll(rel)) {
        const mode=match[1], start=s.slice(0,match.index);
        const end=s.slice(match.index+mode.length).trim();
        const key=fieldFor(start.match(before)?.[1] || end.match(/^(?:(?:the|as|its|my)\s+)?(hole|width|thickness|thick|wide|height|length|tall|depth|size|loop)\b/)?.[1] || mode, target);
        const step=key==='thickness'||key==='hole'?0.5:round(base[key]*0.15);
        patch[key]= /double|twice/.test(mode)?base[key]*2:/half|halve/.test(mode)?base[key]/2:base[key]+(decrease.test(mode)?-step:step);
      }
    }
    if (!Object.keys(patch).length) return fail('Try “heart keyring with Emma”, “4 mm thick” or “make it blue”.');
    for (const k of ['width','height','thickness','depth','hole']) if (k in patch) {
      const n=round(patch[k]);
      if (!Number.isFinite(n)||n<0||(n===0 && k!=='hole')) return fail('Use positive sizes. To remove a hole, say “no hole”.');
      patch[k]=n;
    }
    if (target==='box' && patch.hole>0) return fail('The tray has a solid bottom. Pick a tag or nameplate to add a hole.');
    if ('height' in patch && !['box','plate','tag'].includes(target)) return fail('That shape keeps its proportions. Try setting just the width.');
    if ('depth' in patch && target!=='box') return fail('Depth sets the height of an open tray. Try “3 mm thick” for a flat design.');
    const details = [];
    if (patch.kind) details.push(nouns[patch.kind]);
    if ('label' in patch) details.push(patch.label || 'No lettering');
    const traits = {width:'wide',height:target==='box'?'front to back':'high',thickness:'thick',depth:'deep',hole:'hole'};
    for (const [k,name] of Object.entries(traits)) if (k in patch) details.push(patch[k]===0?'No hole':patch[k]+' mm '+name);
    if (patch.color) details.push('Preview color changed');
    return {ok:true,patch,message:details.join(' · ')};
  }
  root.FormAssistant=Object.freeze({parse});
})(typeof window==='undefined'?globalThis:window);
