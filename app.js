const $ = id => document.getElementById(id);
const kimlik = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const iki = n => String(n).padStart(2, '0');
const tarihYaz = d => `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;

function el(etiket, ozellikler = {}, ...cocuklar) {
  const e = Object.assign(document.createElement(etiket), ozellikler);
  e.append(...cocuklar);
  return e;
}
const dugme = (yazi, sinif, tikla) => el('button', { type: 'button', textContent: yazi, className: sinif, onclick: tikla });

// ---------- Veritabanı (telefonun içinde) ----------
const dbHazir = new Promise((tamam, hata) => {
  const istek = indexedDB.open('notlarim', 1);
  istek.onupgradeneeded = () => {
    istek.result.createObjectStore('notlar', { keyPath: 'id' });
  };
  istek.onsuccess = () => tamam(istek.result);
  istek.onerror = () => hata(istek.error);
});
async function islem(depo, mod, is) {
  const db = await dbHazir;
  return new Promise((tamam, hata) => {
    const t = db.transaction(depo, mod);
    const istek = is(t.objectStore(depo));
    t.oncomplete = () => tamam(istek && istek.result);
    t.onerror = t.onabort = () => hata(t.error);
  });
}
const hepsi = depo => islem(depo, 'readonly', s => s.getAll());
const yaz = (depo, veri) => islem(depo, 'readwrite', s => s.put(veri));
const kaldir = (depo, id) => islem(depo, 'readwrite', s => s.delete(id));

// ---------- Sekmeler ----------
document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  document.querySelectorAll('nav button').forEach(x => x.setAttribute('aria-selected', x === b));
  document.querySelectorAll('section').forEach(s => s.hidden = s.id !== 'sayfa-' + b.dataset.sayfa);
  scrollTo(0, 0);
});

function indir(blob, ad) {
  const a = el('a', { href: URL.createObjectURL(blob), download: ad });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// ---------- Notlar ----------
let duzenlenenNot = null, ekler = [];
let gecici = [], listeAdresleri = [];

function medya(ek, adresler) {
  const src = URL.createObjectURL(ek.veri);
  adresler.push(src);
  return ek.tur.startsWith('video')
    ? el('video', { src: src + '#t=0.1', controls: true, playsInline: true, preload: 'metadata' })
    : el('img', { src, alt: ek.ad });
}
function onizle() {
  gecici.forEach(URL.revokeObjectURL); gecici = [];
  $('onizleme').replaceChildren(...ekler.map((ek, i) =>
    el('div', {}, medya(ek, gecici), dugme('Kaldır', 'ikincil genis', () => { ekler.splice(i, 1); onizle(); }))));
}
function notFormu(n) {
  duzenlenenNot = n || null;
  $('notBaslik').value = n ? n.baslik : '';
  $('notMetin').value = n ? n.metin : '';
  ekler = n ? [...n.ekler] : [];
  onizle();
  $('notForm').hidden = false;
  $('notForm').scrollIntoView();
}
$('yeniNot').onclick = () => notFormu();
$('notVazgec').onclick = () => $('notForm').hidden = true;
$('dosyalar').onchange = e => {
  for (const d of e.target.files) ekler.push({ ad: d.name, tur: d.type, veri: d });
  e.target.value = '';
  onizle();
};
$('notForm').onsubmit = async e => {
  e.preventDefault();
  const baslik = $('notBaslik').value.trim(), metin = $('notMetin').value;
  if (!baslik && !metin.trim() && !ekler.length) return alert('Not boş.');
  try {
    await yaz('notlar', { id: duzenlenenNot ? duzenlenenNot.id : kimlik(), tarih: duzenlenenNot ? duzenlenenNot.tarih : Date.now(), baslik, metin, ekler });
  } catch (h) {
    return alert('Kaydedilemedi. Telefonda yer kalmamış olabilir.');
  }
  $('notForm').hidden = true;
  notlariCiz();
};
async function notlariCiz() {
  const notlar = (await hepsi('notlar')).sort((a, b) => b.tarih - a.tarih);
  listeAdresleri.forEach(URL.revokeObjectURL); listeAdresleri = [];
  $('notlar').replaceChildren(...notlar.map(n => el('div', { className: 'kart' },
    el('strong', { textContent: n.baslik, className: 'yazi' }),
    el('div', { className: 'soluk', textContent: new Date(n.tarih).toLocaleString('tr-TR') }),
    el('div', { className: 'yazi', textContent: n.metin }),
    el('div', { className: 'medya' }, ...n.ekler.map(ek => medya(ek, listeAdresleri))),
    el('div', { className: 'satir' },
      dugme('Düzenle', 'ikincil', () => notFormu(n)),
      dugme('Sil', 'sil', async () => { if (confirm('Not silinsin mi?')) { await kaldir('notlar', n.id); notlariCiz(); } }))
  )));
}

// ---------- Yedek ----------
const veriAdresi = blob => new Promise((tamam, hata) => {
  const o = new FileReader();
  o.onload = () => tamam(o.result);
  o.onerror = () => hata(o.error);
  o.readAsDataURL(blob);
});
$('yedekAl').onclick = async () => {
  try {
    const parcalar = ['{"notlar":['];
    const notlar = await hepsi('notlar');
    for (let i = 0; i < notlar.length; i++) {
      const ek = [];
      for (const e of notlar[i].ekler) ek.push({ ...e, veri: await veriAdresi(e.veri) });
      parcalar.push((i ? ',' : '') + JSON.stringify({ ...notlar[i], ekler: ek }));
    }
    parcalar.push(']}');
    indir(new Blob(parcalar, { type: 'application/json' }), `yedek-${tarihYaz(new Date())}.json`);
  } catch { alert('Yedek alınamadı. Videolar çok büyük olabilir.'); }
};
$('yedekYukle').onchange = async e => {
  const dosya = e.target.files[0];
  e.target.value = '';
  if (!dosya) return;
  try {
    const y = JSON.parse(await dosya.text());
    if (!Array.isArray(y.notlar)) throw new Error('biçim');
    for (const n of y.notlar) {
      for (const ek of n.ekler) {
        if (!ek.veri.startsWith('data:')) throw new Error('ek');
        ek.veri = await (await fetch(ek.veri)).blob();
      }
      await yaz('notlar', n);
    }
    notlariCiz();
    alert('Yedek yüklendi.');
  } catch { alert('Bu dosya yüklenemedi.'); }
};

// ---------- Başlangıç ----------
async function basla() {
  // İlk sürümdeki notları yeni sisteme taşı
  const eski = JSON.parse(localStorage.getItem('notlar') || '[]');
  for (let i = 0; i < eski.length; i++)
    await yaz('notlar', { id: 'eski-' + i, tarih: Date.now() - i, baslik: '', metin: eski[i], ekler: [] });
  localStorage.removeItem('notlar');
  localStorage.removeItem('calinan');
  await notlariCiz();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
}
basla();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
