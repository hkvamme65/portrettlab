'use strict';
const $ = id => document.getElementById(id);
const { fit, validVector, isDuplicate, MIN_EXAMPLES, MAX_EXAMPLES } = PortrettMatcher;
const KEY = 'portrettlab-profiler-v1';
const MAX_PROFILES = 30;
const MAX_FACES = 25;
const state = { people: [], samples: [], editId: null, faces: [], busy: false, writable: true };
let modelTask;

function note(id, text = '', tone = '') {
  const node = $(id);
  node.textContent = text;
  node.dataset.tone = tone;
  node.hidden = !text;
}

function fail(text) { return new Error(text); }
function named(name) { return name.normalize('NFC').trim().replace(/\s+/g, ' '); }
function sameName(a, b) { return named(a).toLocaleLowerCase('nb') === named(b).toLocaleLowerCase('nb'); }
function personById(id) { return state.people.find(person => person.id === id); }
function storedExamples() { return personById(state.editId)?.examples ?? []; }
function newId() { return Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join(''); }

function readPeople() {
  try {
    const saved = localStorage.getItem(KEY);
    const data = saved === null ? [] : JSON.parse(saved);
    if (!Array.isArray(data) || !data.every(person => person && typeof person.id === 'string' &&
      typeof person.name === 'string' && Array.isArray(person.examples) &&
      person.examples.length >= MIN_EXAMPLES && person.examples.length <= MAX_EXAMPLES &&
      person.examples.every(validVector))) throw fail('Ugyldig lager');
    state.people = data;
    state.writable = true;
    note('people-message');
  } catch {
    state.people = [];
    state.writable = false;
    note('people-message', 'Kan ikke lese det lokale lageret. Sjekk innstillingene i Safari. Hvis problemet fortsetter, kan du slette nettsteddata for appen.', 'error');
  }
}

function savePeople(next) {
  try {
    if (next.length) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    throw fail('Kunne ikke lagre endringen på denne enheten. Sjekk at Safari tillater lokal lagring og har ledig plass.');
  }
  state.people = next;
  renderPeople();
  refreshControls();
}

function showTab(rec) {
  $('train').hidden = rec;
  $('recognize').hidden = !rec;
  for (const [id, selected] of [['tab-train', !rec], ['tab-rec', rec]]) {
    $(id).setAttribute('aria-selected', String(selected));
    $(id).tabIndex = selected ? 0 : -1;
  }
  $('hero-kicker').textContent = rec ? '02 / Gjenkjenn' : '01 / Tren nettverket';
  $('hero-title').replaceChildren(rec ? 'Hvem er' : 'Lær inn', document.createElement('br'), rec ? 'i bildet?' : 'et ansikt.');
  $('hero-lead').textContent = rec ? 'Ta et bilde av én eller flere personer, og bekreft hvert forslag.' :
    'Bruk flere bilder av samme person. Gjenta for hver person appen skal kjenne igjen.';
}

function refreshControls() {
  const saved = storedExamples().length;
  const total = saved + state.samples.length;
  const canAdd = state.writable && (state.editId || state.people.length < MAX_PROFILES);
  $('train-fields').disabled = state.busy || !canAdd;
  $('train-take').disabled = $('train-pick').disabled = !$('train-consent').checked || total >= MAX_EXAMPLES;
  $('train-submit').disabled = total < MIN_EXAMPLES || !$('train-consent').checked || !state.samples.length;
  $('sample-count').textContent = saved ? `${total} av maks ${MAX_EXAMPLES} bilder · ${state.samples.length} nye` :
    total < MIN_EXAMPLES ? `${total} av minst ${MIN_EXAMPLES} bilder` : `${total} av maks ${MAX_EXAMPLES} bilder`;
  $('sample-progress').value = Math.min(MIN_EXAMPLES, total);
  $('clear-samples').hidden = !state.samples.length;
  $('cancel-edit').hidden = !state.editId;
  $('cancel-edit').disabled = state.busy;
  $('rec-fields').disabled = state.busy || !state.people.length;
  $('rec-take').disabled = $('rec-pick').disabled = !$('rec-consent').checked;
  $('no-profiles').hidden = !!state.people.length;
  $('delete-all').disabled = state.busy;
  for (const item of $('people-list').querySelectorAll('button')) item.disabled = state.busy;
}

function button(text, className, handler) {
  const node = document.createElement('button');
  node.type = 'button'; node.className = className; node.textContent = text;
  node.addEventListener('click', handler);
  return node;
}

function renderPeople() {
  const sorted = state.people.slice().sort((a, b) => a.name.localeCompare(b.name, 'nb'));
  $('people-count').textContent = String(sorted.length);
  $('people-empty').hidden = !!sorted.length;
  $('delete-all').hidden = !sorted.length && state.writable;
  $('delete-all').textContent = state.writable ? 'Slett alle personer' : 'Slett uleselige data';
  $('people-list').replaceChildren(...sorted.map(person => {
    const row = document.createElement('li'); row.className = 'person';
    const label = document.createElement('div');
    const name = document.createElement('strong'); name.textContent = person.name;
    const count = document.createElement('small'); count.textContent = `Ansiktsprofiler fra ${person.examples.length} bilder`;
    label.append(name, count);
    const actions = document.createElement('div'); actions.className = 'actions';
    const add = button('Flere bilder', 'text-button', () => {
      if (state.samples.length && !confirm('Vil du forkaste de nye treningsbildene?')) return;
      resetTrain(person); showTab(false); $('tab-train').focus();
    });
    const del = button('Slett', 'text-button danger', () => deletePeople(person));
    add.setAttribute('aria-label', `Legg til flere bilder av ${person.name}`);
    del.setAttribute('aria-label', `Slett ${person.name}`);
    actions.append(add, del); row.append(label, actions);
    return row;
  }));
}

function resetTrain(person) {
  state.editId = person?.id ?? null;
  state.samples = [];
  $('train-form').reset();
  $('person-name').value = person?.name ?? '';
  $('person-name').readOnly = !!person;
  $('train-title').textContent = person ? `Flere bilder av ${person.name}` : 'Legg til en person';
  note('train-message');
  refreshControls();
}

function clearResult() {
  state.faces = [];
  $('faces').replaceChildren();
  $('preview').width = $('preview').height = 1;
  $('results').hidden = true;
  note('rec-message');
}

function deletePeople(person) {
  const prompt = person ? `Slette ${person.name} og alle ansiktsprofilene deres fra denne enheten?` :
    state.writable ? 'Slette alle personer og ansiktsprofiler fra denne enheten?' : 'Slette uleselige profildata fra denne enheten?';
  if (!confirm(prompt)) return;
  try {
    savePeople(person ? state.people.filter(item => item.id !== person.id) : []);
    if (!state.writable) { readPeople(); renderPeople(); }
    if (!person || state.editId === person.id) resetTrain();
    clearResult();
    note('people-message', person ? `${person.name} er slettet.` : 'Alle personer er slettet.', 'success');
  } catch (error) { note('people-message', error.message, 'error'); }
}

function loadModel() {
  if (!modelTask) {
    modelTask = (async () => {
      if (!window.faceapi) throw fail('Fant ikke modellen. Åpne appen fra nettadressen der Portrettlab er publisert.');
      try {
        await faceapi.tf.ready();
        const url = new URL('models/', location.href).href.replace(/\/$/, '');
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(url),
          faceapi.nets.faceLandmark68TinyNet.loadFromUri(url),
          faceapi.nets.faceRecognitionNet.loadFromUri(url),
        ]);
      } catch { throw fail('Kunne ikke laste modellen. Sjekk nettforbindelsen, og prøv igjen.'); }
    })().catch(error => { modelTask = undefined; throw error; });
  }
  return modelTask;
}

async function readImage(file) {
  if (file.size > 40 * 1024 * 1024) throw fail('Bildet er større enn 40 MB. Velg et mindre bilde.');
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(fail('Kan ikke åpne bildet. Prøv å ta et nytt bilde eller velg et JPEG- eller PNG-bilde.'));
      image.src = url;
    });
    const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally { URL.revokeObjectURL(url); image.removeAttribute('src'); }
}

async function scan(canvas, multiple) {
  const run = async () => {
    const detect = inputSize => faceapi.detectAllFaces(canvas, new faceapi.TinyFaceDetectorOptions({ inputSize, scoreThreshold: 0.5 }));
    let detections = await detect(multiple ? 608 : 416);
    // At lower resolution the detector can find faces that fill almost the entire image.
    if (!detections.length) detections = await detect(224);
    const sorted = detections.sort((a, b) => b.score - a.score).slice(0, MAX_FACES)
      .sort((a, b) => a.box.x - b.box.x || a.box.y - b.box.y);
    if (!multiple && detections.length !== 1) return { count: detections.length, faces: [] };
    const faces = [];
    for (const detection of sorted) {
      const [crop] = await faceapi.extractFaces(canvas, [detection]);
      try {
        const marks = await faceapi.nets.faceLandmark68TinyNet.detectLandmarks(crop);
        // Use a face-aligned crop from the full image, so eyes and mouth line up across photos.
        const aligned = marks.shiftBy(detection.box.x, detection.box.y).align();
        const [face] = await faceapi.extractFaces(canvas, [aligned]);
        try {
          const vector = Array.from(await faceapi.nets.faceRecognitionNet.computeFaceDescriptor(face));
          if (!validVector(vector)) throw fail('Modellen ga et ugyldig ansiktsresultat.');
          faces.push({ box: detection.box, vector });
        } finally { face.width = face.height = 1; }
      } finally { crop.width = crop.height = 1; }
    }
    return { count: detections.length, faces };
  };
  try { return await run(); }
  catch (error) {
    console.warn('Portrettlab: bildeanalyse', error);
    if (faceapi.tf.getBackend() !== 'cpu') {
      try { if (await faceapi.tf.setBackend('cpu')) return await run(); }
      catch (fallbackError) { console.warn('Portrettlab: CPU', fallbackError); }
    }
    throw fail('Kunne ikke analysere bildet. Prøv et nytt bilde med tydelige ansikter.');
  }
}

async function trainOn(files) {
  const skipped = new Map();
  const base = storedExamples();
  let accepted = 0;
  const pending = files.slice(0, MAX_EXAMPLES);
  if (pending.length < files.length) skipped.set('for mange bilder valgt', files.length - pending.length);
  for (const [index, file] of pending.entries()) {
    note('train-message', `Sjekker bilde ${index + 1} av ${pending.length} …`);
    let canvas;
    try {
      if (base.length + state.samples.length >= MAX_EXAMPLES) throw fail('grensen er nådd');
      canvas = await readImage(file);
      const { count, faces } = await scan(canvas, false);
      if (!count) throw fail('fant ikke et ansikt');
      if (count > 1) throw fail('flere ansikter på bildet');
      if (faces[0].box.width < 55) throw fail('ansiktet er for lite');
      const { vector } = faces[0];
      if (isDuplicate(vector, [...base, ...state.samples])) throw fail('for likt et bilde som er lagt til');
      state.samples.push(vector);
      accepted++;
      refreshControls();
    } catch (error) { skipped.set(error.message, (skipped.get(error.message) ?? 0) + 1); }
    finally { if (canvas) canvas.width = canvas.height = 1; }
  }
  const reasons = [...skipped].map(([reason, n]) => `${n} × ${reason}`).join('; ');
  note('train-message', `${accepted} ${accepted === 1 ? 'nytt bilde klart' : 'nye bilder klare'}.${reasons ? ` Hoppet over: ${reasons}.` : ''}`, accepted ? 'success' : 'error');
}

function renderPreview(src) {
  const canvas = $('preview');
  canvas.width = src.width; canvas.height = src.height;
  canvas.setAttribute('aria-label', `Bildet har ${state.faces.length} nummererte ansikter`);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(src, 0, 0);
  const size = Math.max(15, Math.round(Math.max(src.width, src.height) * 0.039));
  ctx.font = `bold ${Math.round(size * .67)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  state.faces.forEach(({ box }, i) => {
    ctx.lineWidth = Math.max(3, size / 11);
    ctx.strokeStyle = '#211d43';
    ctx.strokeRect(box.x - 1, box.y - 1, box.width + 2, box.height + 2);
    ctx.strokeStyle = '#ffd095';
    ctx.strokeRect(box.x + 1, box.y + 1, box.width - 2, box.height - 2);
    const x = Math.min(src.width - size / 2, Math.max(size / 2, box.x + size / 2));
    const y = Math.min(src.height - size / 2, Math.max(size / 2, box.y));
    ctx.fillStyle = '#ffd095';
    ctx.beginPath(); ctx.arc(x, y, size / 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#211d43'; ctx.fillText(String(i + 1), x, y);
  });
}

function renderFaces(focusIndex = -1) {
  $('faces').replaceChildren(...state.faces.map((face, i) => {
    const row = document.createElement('li'); row.className = 'face';
    const title = document.createElement('h4'); title.className = 'face-title';
    title.tabIndex = -1;
    const badge = document.createElement('span'); badge.className = 'number'; badge.textContent = String(i + 1); badge.setAttribute('aria-hidden', 'true');
    const guess = personById(face.guess);
    const selected = personById(face.confirmed);
    let heading = `Ansikt ${i + 1}: `;
    heading += face.done ? (selected ? `${selected.name} · bekreftet` : 'ukjent · bekreftet') :
      face.correcting ? 'velg riktig person' : guess ? `Er dette ${guess.name}?` : 'ukjent person';
    title.append(badge, heading); row.append(title);
    const actions = document.createElement('div'); actions.className = 'actions';
    if (face.done) {
      if (selected && !face.learned) actions.append(button('Bruk som treningsbilde', 'secondary', () => learn(face, i)));
      if (!face.learned) actions.append(button('Endre svar', 'text-button', () => {
        face.done = false; face.correcting = true; face.confirmed = null; renderFaces(i);
      }));
    } else if (face.correcting) {
      const label = document.createElement('label'); label.htmlFor = `correct-${i}`; label.textContent = 'Hvem er dette?';
      const select = document.createElement('select'); select.id = label.htmlFor;
      select.append(new Option('Ukjent / ikke registrert', ''));
      for (const person of state.people.slice().sort((a, b) => a.name.localeCompare(b.name, 'nb'))) {
        const option = new Option(person.name, person.id);
        option.disabled = state.faces.some(other => other !== face && other.done && other.confirmed === person.id);
        select.append(option);
      }
      row.append(label, select);
      actions.append(button('Bekreft svar', 'primary', () => confirmFace(face, select.value, i)));
    } else if (guess) {
      actions.append(button('Ja, det stemmer', 'primary', () => confirmFace(face, guess.id, i)),
        button('Nei, velg riktig', 'secondary', () => { face.correcting = true; renderFaces(i); }));
    } else {
      actions.append(button('Bekreft ukjent', 'secondary', () => confirmFace(face, '', i)),
        button('Velg person', 'text-button', () => { face.correcting = true; renderFaces(i); }));
    }
    row.append(actions);
    if (face.message) {
      const p = document.createElement('p'); p.className = 'message'; p.dataset.tone = face.error ? 'error' : 'success';
      p.setAttribute('role', 'status'); p.textContent = face.message; row.append(p);
    }
    return row;
  }));
  if (focusIndex >= 0) $('faces').children[focusIndex]?.querySelector('h4')?.focus();
}

function confirmFace(face, id, i) {
  if (id && state.faces.some(other => other !== face && other.done && other.confirmed === id)) {
    face.correcting = true; face.message = 'Du har allerede bekreftet denne personen i bildet. Velg en annen.'; face.error = true;
  } else {
    face.confirmed = id || null; face.done = true; face.message = ''; face.error = false;
  }
  renderFaces(i);
}

function learn(face, i) {
  const person = personById(face.confirmed);
  if (!person || face.learned) return;
  try {
    if (person.examples.length >= MAX_EXAMPLES) throw fail(`Profilen har allerede ${MAX_EXAMPLES} bilder.`);
    if (isDuplicate(face.vector, person.examples)) throw fail('Ansiktet ligner for mye på et treningsbilde som er lagret fra før.');
    savePeople(state.people.map(other => other === person ? { ...person, examples: [...person.examples, face.vector] } : other));
    face.learned = true; face.error = false; face.message = 'Ansiktsprofilen fra bildet er lagt til.';
  } catch (error) { face.error = true; face.message = error.message; }
  renderFaces(i);
}

async function recognize(file) {
  const canvas = await readImage(file);
  try {
    const { count, faces } = await scan(canvas, true);
    if (!count) throw fail('Fant ingen ansikter. Prøv et bilde der ansiktene er større og bedre belyst.');
    const predict = fit(state.people);
    state.faces = faces.map(face => ({ ...face, guess: null }));
    const claimed = new Set();
    const guesses = state.faces.map(face => ({ face, match: predict(face.vector) })).filter(result => result.match)
      .sort((a, b) => a.match.distance - b.match.distance);
    // Use each name only once in a group photo. Leave weaker duplicates for manual review.
    for (const { face, match } of guesses) {
      if (!claimed.has(match.id)) { face.guess = match.id; claimed.add(match.id); }
    }
    renderPreview(canvas);
    renderFaces();
    $('results').hidden = false;
    note('rec-message', count > MAX_FACES ? `Fant ${count} ansikter. Viser de ${MAX_FACES} tydeligste. Bruk et mindre gruppebilde for å sjekke resten.` :
      `Fant ${count} ${count === 1 ? 'ansikt' : 'ansikter'}. Sjekk hvert forslag.`, 'success');
  } finally { canvas.width = canvas.height = 1; }
}

async function processFiles(event, training) {
  const files = Array.from(event.target.files);
  event.target.value = '';
  if (!files.length || state.busy || !(training ? $('train-consent').checked : $('rec-consent').checked)) return;
  if (!training) clearResult();
  const id = training ? 'train-message' : 'rec-message';
  state.busy = true; refreshControls();
  note(id, modelTask ? 'Gjør klar bildet …' : 'Laster ansiktsmodellen …');
  try {
    await loadModel();
    if (training) await trainOn(files);
    else await recognize(files[0]);
  } catch (error) { note(id, error.message, 'error'); }
  finally { state.busy = false; refreshControls(); }
}

$('train-form').addEventListener('submit', event => {
  event.preventDefault();
  if (state.busy || $('train-submit').disabled || $('train-fields').disabled) return;
  const name = named($('person-name').value);
  if (!name) { note('train-message', 'Skriv inn et navn eller kallenavn.', 'error'); $('person-name').focus(); return; }
  if (state.people.some(person => person.id !== state.editId && sameName(person.name, name))) {
    note('train-message', 'Navnet finnes fra før. Bruk et annet navn, eller velg «Flere bilder» på den lagrede personen.', 'error'); return;
  }
  const updated = { id: state.editId ?? newId(), name, examples: [...storedExamples(), ...state.samples] };
  try {
    savePeople(state.editId ? state.people.map(p => p.id === state.editId ? updated : p) : [...state.people, updated]);
    clearResult(); resetTrain();
    note('train-message', `${name} er klar for gjenkjenning.`, 'success');
    if (state.people.length >= MAX_PROFILES) note('train-message', `${name} er klar. Du har nådd grensen på ${MAX_PROFILES} personer.`, 'success');
  } catch (error) { note('train-message', error.message, 'error'); }
});

for (const [trigger, input, training] of [
  ['train-take', 'train-camera', true], ['train-pick', 'train-gallery', true],
  ['rec-take', 'rec-camera', false], ['rec-pick', 'rec-gallery', false],
]) {
  $(trigger).addEventListener('click', () => $(input).click());
  $(input).addEventListener('change', event => processFiles(event, training));
}
$('tab-train').addEventListener('click', () => showTab(false));
$('tab-rec').addEventListener('click', () => showTab(true));
$('go-train').addEventListener('click', () => { showTab(false); $('tab-train').focus(); });
$('modes').addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const rec = event.key === 'End' || (event.key.startsWith('Arrow') && $('recognize').hidden);
  showTab(rec); $(rec ? 'tab-rec' : 'tab-train').focus();
});
$('train-consent').addEventListener('change', () => {
  if (!$('train-consent').checked) { state.samples = []; note('train-message'); }
  refreshControls();
});
$('rec-consent').addEventListener('change', () => { if (!$('rec-consent').checked) clearResult(); refreshControls(); });
$('clear-samples').addEventListener('click', () => { state.samples = []; note('train-message'); refreshControls(); });
$('cancel-edit').addEventListener('click', () => { if (!state.samples.length || confirm('Vil du forkaste de nye treningsbildene?')) resetTrain(); });
$('delete-all').addEventListener('click', () => deletePeople());
$('clear-result').addEventListener('click', () => { clearResult(); $('rec-take').focus(); });

readPeople(); renderPeople(); refreshControls();
if (location.protocol === 'file:') {
  note('device-status', 'Åpne appen fra en nettadresse, ikke fra en lokal HTML-fil. Se README for oppstart.', 'error');
} else if ('serviceWorker' in navigator) {
  const ready = () => note('device-status', 'Appen er klar til bruk uten nett på denne enheten.');
  if (navigator.serviceWorker.controller) ready();
  else navigator.serviceWorker.addEventListener('controllerchange', ready, { once: true });
  const noOffline = () => {
    if (!navigator.serviceWorker.controller) note('device-status', 'Bruk appen med nettforbindelse. Frakoblet bruk er ikke tilgjengelig.');
  };
  navigator.serviceWorker.register('./sw.js').then(registration => {
    const watchInstall = () => {
      const worker = registration.installing;
      if (!worker) return;
      const check = () => { if (worker.state === 'redundant') noOffline(); };
      worker.addEventListener('statechange', check);
      check();
    };
    registration.addEventListener('updatefound', watchInstall);
    watchInstall();
  }).catch(noOffline);
} else {
  note('device-status', 'Bruk appen med nettforbindelse. Frakoblet bruk krever HTTPS.');
}
