# taqdimot-9-oy

Veloce — premium avtomobil ijarasi va savdosi uchun statik sayt.

## Veloce AI — o'zbek tilidagi ovozli maslahatchi

`assets/veloce-ai.js` — saytning barcha sahifalariga ulangan AI agent widgeti
(o'ng pastki burchakdagi tugma). Hech qanday build yoki kutubxona talab qilmaydi.

### Imkoniyatlari

| Imkoniyat | Izoh |
|---|---|
| **Ovozli kiritish** | Web Speech API (`SpeechRecognition`). Til: `uz-UZ`, brauzer qo'llamasa avtomatik `tr-TR` → `ru-RU` ga o'tadi |
| **Ovozli javob** | Haqiqiy o'zbek TTS (Aisha / Azure) — quyidagi bo'limga qarang. Xizmat ulanmagan bo'lsa brauzer sintezatoriga qaytadi. Karnay tugmasi bilan o'chiriladi |
| **So'rov tahlili** | Har bir so'rovdan **niyat**, **byudjet**, **kuzov turi**, **brend** va **xarakter** (oilaviy / tejamkor / hashamatli / tezkor) ajratib olinadi va panel tepasida chip ko'rinishida ko'rsatiladi |
| **Lotin + kirill** | "Мен арзон машина қидиряпман" ham tushuniladi |
| **Real katalog** | Tavsiyalar sahifadagi haqiqiy `CARS` massividan olinadi (bosh sahifada kunlik ijara narxi, `buy.html` da sotuv narxi) |
| **Agent harakatlari** | Saytdagi filtrlarni o'zi sozlaydi, buyurtma/baholash/saqlanganlar modalini ochadi, kerakli sahifaga o'tkazadi |

### Misol so'rovlar

- "Kuniga 500 dollargacha sport mashina kerak"
- "Oilam uchun krossover, byudjet 250 ming"
- "To'y uchun kabriolet bormi?"
- "Lamborghini va Ferrari ni solishtir"
- "Qanday hujjat kerak?"

### Saytga kirganda avtomatik salomlashish

Sahifa ochilgandan ~1.2 soniya keyin AI tugmasi ustida pufakcha chiqadi va sayt
haqida qisqacha **ovozli** tanishtiruv beradi:

- **Birinchi kirishda** — to'liq tanishtiruv (sahifasiga qarab har xil matn)
- **Sayt ichida boshqa sahifaga o'tganda** — bir qatorlik qisqa eslatma
  (`sessionStorage` orqali; brauzer yopilib qayta kirilsa yana to'liq matn aytiladi)

> **Autoplay haqida.** Brauzerlar foydalanuvchi sahifada biror joyni bosmaguncha
> ovozni bloklaydi. Shuning uchun agent avval ovoz bilan urinib ko'radi; bloklansa
> pufakchada matn qolib, "🔊 Ovozni eshitish uchun bosing" yozuvi chiqadi va
> birinchi bosishda o'zi gapiradi. Ya'ni ovoz chiqmay qolsa ham foydalanuvchi
> tanishtiruvni ko'radi.

Boshqarish:

```js
VeloceAI.setIntro(false);   // avtomatik salomlashuvni butunlay o'chirish
VeloceAI.setIntro(true);    // qayta yoqish
VeloceAI.playIntro();       // hoziroq qayta aytib berish (demo uchun qulay)
```

Paneldagi karnay tugmasi ovozni umuman o'chiradi — u holda salomlashuv faqat
matn ko'rinishida chiqadi. Tanlov `localStorage` da saqlanadi.

### Haqiqiy o'zbekcha ovoz (TTS)

> **Muhim:** brauzerlarning o'z ovoz sintezatorida (`speechSynthesis`) **o'zbek
> ovozi yo'q** — u o'zbekcha matnni turkcha/ruscha talaffuzda o'qiydi. Google
> Translate TTS ham o'zbekchani qo'llamaydi (`tl=uz` → HTTP 400). Haqiqiy o'zbek
> ovozi uchun tashqi xizmat kerak.

Widget bir nechta provayderni qo'llaydi, biri ishlamasa keyingisiga o'tadi:

| Provayder | Ovoz | Izoh |
|---|---|---|
| `aisha` | Gulnoza (o'zbek) | [aisha.group](https://aisha.group/en/tts-uzbek) — o'zbek fonetikasiga moslangan; mood va tezlik sozlanadi |
| `azure` | `uz-UZ-MadinaNeural`, `uz-UZ-SardorNeural` | Microsoft Azure Speech neural ovozlari |
| `proxy` | yuqoridagilardan biri | **Tavsiya etiladi** — API kalit serverda qoladi |
| `browser` | tizim ovozi | Zaxira; o'zbekcha emas |

#### Tavsiya etiladigan yo'l — proxy server

API kalitni brauzerdagi JS ga yozib bo'lmaydi: saytga kirgan har kim uni ko'radi
va sizning hisobingizdan foydalanadi. Repo ichida shu muammoni hal qiladigan
kutubxonasiz server bor — kalitni o'zida saqlaydi va saytni ham beradi:

```bash
# 1) Kalit ishlayotganini tekshirish (audio faylga yozadi)
AISHA_API_KEY=sizning_kalitingiz node server/tts-proxy.js --test "Assalomu alaykum"

# 2) Saytni ovoz bilan ishga tushirish
AISHA_API_KEY=sizning_kalitingiz node server/tts-proxy.js
#  -> http://localhost:5173
```

Azure bilan:

```bash
AZURE_KEY=xxx AZURE_REGION=westeurope AZURE_VOICE=uz-UZ-SardorNeural node server/tts-proxy.js
```

Kalit: [space.aisha.group](https://space.aisha.group) (Aisha) yoki Azure portali.
Server javoblarni keshlaydi — bir xil matn ikkinchi marta so'ralmaydi.

Sahifalarga `window.VELOCE_TTS = { provider:'proxy', url:'/api/tts' }` allaqachon
yozilgan, ya'ni server ishga tushsa ovoz avtomatik ulanadi. Server bo'lmasa
(`file://` yoki oddiy statik hosting) widget konsolga ogohlantirish yozib,
brauzer ovoziga qaytadi — sayt baribir ishlayveradi.

> Qo'shimcha foyda: bu server saytni `http://` orqali beradi, shuning uchun
> `assets/car3d.js` kabi ES-modullar `file://` dagi CORS xatosisiz ishlaydi.

#### Serversiz (faqat lokal demo uchun)

```js
VeloceAI.voice.use('aisha', { apiKey: '...', mood: 'Cheerful' });
VeloceAI.voice.test();       // darhol sinab ko'rish
VeloceAI.voice.current();    // hozirgi provayder
VeloceAI.voice.use('browser');
VeloceAI.voice.forget();     // saqlangan sozlamani o'chirish
```

Bu holda kalit brauzerda ochiq ko'rinadi — ommaviy saytda ishlatmang.

### Demo / taqdimot rejimi

Panelni avtomatik ochish yoki tayyor savol bilan ochish:

```
index.html?ai=open
index.html?ai=Kuniga+500+dollargacha+sport+mashina
```

### Haqiqiy LLM ga ulash (ixtiyoriy)

Hozircha javoblar brauzerdagi lokal dvigatel orqali beriladi. Haqiqiy model
(masalan Claude API) ga ulash uchun **backend proxy** kerak — API kalit hech
qachon brauzerga qo'yilmaydi:

```js
VeloceAI.connectEndpoint('/api/ai-chat');
// yoki o'z funksiyangiz bilan:
VeloceAI.connect(async (text, ctx) => {
  const r = await fetch('/api/ai-chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: text, context: ctx })
  });
  return (await r.json()).reply;   // o'zbekcha matn
});
```

`ctx` ichida sahifa turi, so'rov tahlili, katalog va oxirgi 8 ta xabar yuboriladi.
Server javob bermasa yoki xato qaytarsa — lokal dvigatel zaxira sifatida ishlaydi.

### Ochiq API

```js
VeloceAI.open() / .close()
VeloceAI.ask("Menga elektromobil tavsiya qiling")
VeloceAI.analyze("250 minggacha krossover")   // { intent, tags, brand, budget, traits }
VeloceAI.recommend("tez mashina")             // [{ car, score, why }]
VeloceAI.speak("Assalomu alaykum")
```

> Ovozli kiritish Chrome / Edge / Safari da ishlaydi. Firefox `SpeechRecognition`
> ni qo'llamaydi — u yerda agent matn rejimida ishlaydi va shu haqda ogohlantiradi.
