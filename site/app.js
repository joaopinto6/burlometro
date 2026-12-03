const $ = (id) => document.getElementById(id);
const root = document.documentElement;

// Requests left today, and messages analysed ever

function bold(number) {
  const element = document.createElement('strong');
  element.textContent = number.toLocaleString('pt-PT');
  return element;
}

function showQuota({ remaining, resets_at, total }) {
  $('total').replaceChildren(bold(total), total === 1 ? ' mensagem\nanalisada até hoje' : ' mensagens\nanalisadas até hoje');
  if (remaining > 0) {
    $('quota').replaceChildren(remaining === 1 ? 'Resta ' : 'Restam ', bold(remaining), remaining === 1 ? ' análise' : ' análises', '\nhoje para a comunidade');
  } else {
    const time = new Date(resets_at).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
    $('quota').textContent = `As análises de hoje acabaram. Voltam às ${time}.`;
  }
  $('submit').disabled = remaining === 0;
}

async function loadQuota() {
  try {
    showQuota(await (await fetch('/api/quota')).json());
  } catch {
    $('quota').textContent = 'Sem ligação ao Burlómetro. Verifique a internet.';
  }
}

loadQuota();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !$('scale').classList.contains('busy')) loadQuota();
});

// Result

function clearResult() {
  delete root.dataset.verdict;
  root.style.setProperty('--risk', 0);
  $('result').hidden = true;
  $('error').textContent = '';
}

function showResult({ risk, explanation, signs, advice }) {
  const [verdict, title] =
    risk >= 70 ? ['scam', 'É quase de certeza burla'] :
    risk >= 35 ? ['warning', 'Desconfie desta mensagem'] :
    ['safe', 'Sem sinais de burla'];
  root.dataset.verdict = verdict;
  root.style.setProperty('--risk', risk);
  $('verdict').textContent = title;
  $('explanation').textContent = explanation;
  $('signs').replaceChildren(...signs.map((sign) => {
    const item = document.createElement('li');
    item.textContent = sign;
    return item;
  }));
  $('advice').textContent = advice;
  $('result').hidden = false;
  $('scale').scrollIntoView({ block: 'start', behavior: 'smooth' });
}

$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const message = $('message').value.trim();
  clearResult();
  if (!message) {
    $('error').textContent = 'Cole a mensagem ou escolha uma imagem.';
    return;
  }

  $('scale').classList.add('busy');
  $('submit').disabled = true;
  $('submit').textContent = 'A analisar…';
  let quota;
  try {
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });
    const data = await response.json();
    quota = data.quota;
    if (response.ok) showResult(data);
    else $('error').textContent = data.error;
  } catch {
    $('error').textContent = 'Não foi possível ligar ao Burlómetro. Tente outra vez.';
  }
  $('scale').classList.remove('busy');
  $('submit').disabled = false;
  $('submit').textContent = 'Analisar';
  if (quota) showQuota(quota);
});

$('message').addEventListener('input', clearResult);

// Images: the text is read here, on the device, and only the text is sent

let ocr; // loaded the first time an image is used

async function readImage(file) {
  clearResult();
  $('file-label').textContent = 'A ler…';
  $('submit').disabled = true;
  try {
    ocr ??= import('https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js')
      .then(({ default: Tesseract }) => Tesseract.createWorker('por'));
    const { data } = await (await ocr).recognize(file);
    const text = data.text.trim();
    if (text) $('message').value = [$('message').value.trim(), text].filter(Boolean).join('\n');
    else $('error').textContent = 'Essa imagem não tem texto legível. Tente com uma captura de ecrã.';
  } catch {
    ocr = undefined;
    $('error').textContent = 'Não foi possível ler essa imagem. Copie o texto da mensagem.';
  }
  $('file-label').textContent = 'Usar imagem';
  $('submit').disabled = false;
}

function pickImage(event, files) {
  const file = [...files].find(({ type }) => type.startsWith('image/'));
  if (!file) return;
  event.preventDefault();
  readImage(file);
}

$('file').addEventListener('change', (event) => {
  pickImage(event, event.target.files);
  event.target.value = ''; // so the same image can be chosen again
});
document.addEventListener('paste', (event) => pickImage(event, event.clipboardData.files));
document.addEventListener('dragover', (event) => event.preventDefault());
document.addEventListener('drop', (event) => pickImage(event, event.dataTransfer.files));

// Install as an app

navigator.serviceWorker?.register('/sw.js');

let installPrompt;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  $('install').hidden = false;
});
window.addEventListener('appinstalled', () => { $('install').hidden = true; });
if (navigator.standalone === false) $('install').hidden = false; // iPhone: no prompt, only instructions
$('install').addEventListener('click', () => {
  if (installPrompt) installPrompt.prompt();
  else $('install-help').hidden = false;
});

// Shared from another app (the service worker left it here)

if (new URLSearchParams(location.search).has('partilhado')) {
  history.replaceState(null, '', '/');
  const shared = await caches.open('shared');
  $('message').value = await (await shared.match('/shared-text'))?.text() ?? '';
  const sharedImage = await shared.match('/shared-image');
  if (sharedImage) readImage(await sharedImage.blob());
  await caches.delete('shared');
}
