/*
  Everything a person may want to change lives in this file:
  names, date, venue, map point and all texts in three languages.
  (\u00a0 in a text is a space at which the line may not break: it keeps a short word with the next one.)
*/
window.INVITE = {
  /* Wedding start, with the Tashkent offset (+05:00), so the countdown is right in any time zone. */
  dateISO: '2027-01-09T18:00:00+05:00',

  /* The venue on the map: Huvaydo restorani, Beruniy shoh ko'chasi 24 (point taken from Google Maps). */
  venue: {
    lat: 41.3405784,
    lng: 69.2058045,
    zoom: 16,
    /* What "Open in Google Maps" searches for, so the place card opens and not a bare pin. */
    googleQuery: "Huvaydo restorani, Beruniy shoh ko'chasi 24, Toshkent"
  },

  /* Background music. Leave empty to hide the music button.
     J. Pachelbel, Canon (arr. Frank Hudson), played by the Strolling Strings of the United States Air Force Band (2004):
     public domain (a work of the US government), no credit required; chosen by the couple. Source: Wikimedia Commons,
     File:Canon_(2004)_-_Strolling_Strings_-_United_States_Air_Force_Band.mp3 (original in design/music-src/).
     Silence trimmed, 4.5 dB quieter, faded in and out for the loop, AAC 96 kbit/s (afconvert and a Ruby script). */
  music: 'assets/audio/music-canon.m4a',

  /* Visit counter (js/stats.js): the address of the couple's Google Sheet web app, ending in /exec
     (tools/stats-google-sheet.gs explains how to make it). Empty: nothing is counted. */
  statsEndpoint: 'https://script.google.com/macros/s/AKfycbzDm9LZy3DHpKJdPYjYoKwu_v1UknrIHZTOdolukhtKY4vl0RW1kBGwjSa7WcIxlEFM/exec',

  langs: ['uz', 'ru', 'en'],
  defaultLang: 'uz',

  text: {
    uz: {
      meta: { title: 'Dilmurod & Muslimaxon — toʻy taklifnomasi' },
      intro: { tap: 'Ochish uchun bosing', open: 'Taklifnomani ochish uchun bosing' },
      hero: { invite: 'Nikoh toʻyiga taklifnoma' },
      /* The invitation itself, in the family's name: before + names + after make one sentence. */
      invite: {
        greeting: 'Assalomu alaykum, hurmatli mehmonimiz!',
        before: 'Sizni farzandlarimiz',
        names: 'Dilmurod va Muslimaxon',   // the family's wording: the names alone, no ending
        after: 'nikoh toʻylari munosabati bilan yoziladigan fayzli dasturxonimizga taklif etamiz.',
        regards: 'Ehtirom ila',                // no comma after it in Uzbek
        family: 'Abdusattor Rahimovlar oilasi'
      },
      couple: { first: 'Dilmurod', second: 'Muslimaxon', and: 'va' },
      event: {
        date: '2027-yil\u00a09-yanvar',             // year first: the official Uzbek order
        time: 'shanba, soat\u00a018:00',
        venue: '«Huvaydo» toʻyxonasi',
        landmark: 'Moʻljal:\u00a0«Beruniy»\u00a0metro\u00a0bekati, Kichik\u00a0halqa\u00a0yoʻli\u00a0chorrahasi'   // one break: after the comma
      },
      count: {
        title: 'Toʻygacha qoldi',
        done: 'Bugun bizning toʻyimiz!',
        d: ['kun'], h: ['soat'], m: ['daqiqa'], s: ['soniya']
      },
      venue: {
        title: 'Vaqt va manzil',
        mapTitle: 'Toʻyxona xaritada',
        gmaps: 'Google xaritada koʻrish',
        ymaps: 'Yandex xaritada koʻrish'
      },
      lang: { label: 'Til' },
      music: { label: 'Musiqa' },
      footer: { line: 'Sizni kutib qolamiz!' }
    },

    ru: {
      meta: { title: 'Дильмурод и Муслимахон — приглашение на свадьбу' },
      intro: { tap: 'Нажмите, чтобы открыть', open: 'Нажмите, чтобы открыть приглашение' },
      hero: { invite: 'Приглашение на\u00a0свадьбу' },
      invite: {
        greeting: 'Дорогие гости!',
        before: 'В\u00a0день свадьбы наших детей',
        names: 'Дильмурода и Муслимахон',      // in the genitive: «свадьбы … Дильмурода и Муслимахон»
        after: 'приглашаем вас к\u00a0праздничному столу.',
        regards: 'С\u00a0уважением,',
        family: 'семья Абдусаттора Рахимова'
      },
      couple: { first: 'Дильмурод', second: 'Муслимахон', and: 'и' },
      event: {
        date: '9\u00a0января 2027\u00a0года',
        time: 'суббота, 18:00',
        venue: 'Ресторан «Хувайдо»',
        landmark: 'Ориентир:\u00a0метро\u00a0«Беруни», перекрёсток\u00a0с\u00a0Малой\u00a0кольцевой\u00a0дорогой'
      },
      count: {
        title: 'До\u00a0свадьбы',
        done: 'Сегодня наша свадьба!',
        d: ['день', 'дня', 'дней'],
        h: ['час', 'часа', 'часов'],
        m: ['минута', 'минуты', 'минут'],
        s: ['секунда', 'секунды', 'секунд']
      },
      venue: {
        title: 'Время и место',
        mapTitle: 'Ресторан на карте',
        gmaps: 'Открыть в Google Картах',
        ymaps: 'Открыть в Яндекс Картах'
      },
      lang: { label: 'Язык' },
      music: { label: 'Музыка' },
      footer: { line: 'С нетерпением ждём вас!' }
    },

    en: {
      meta: { title: 'Dilmurod & Muslimakhon — wedding invitation' },
      intro: { tap: 'Tap to open', open: 'Tap to open the invitation' },
      hero: { invite: 'Wedding invitation' },
      invite: {
        greeting: 'Dear family and\u00a0friends,',
        before: 'We warmly invite you to celebrate the wedding of',
        names: 'Dilmurod and Muslimakhon',
        after: '',
        regards: 'With kindest regards,',
        family: 'Abdusattor Rahimov and family'
      },
      couple: { first: 'Dilmurod', second: 'Muslimakhon', and: 'and' },
      event: {
        date: '9\u00a0January 2027',
        time: 'Saturday, 6\u00a0pm',
        venue: 'Huvaydo Restaurant',
        landmark: 'Near\u00a0Beruniy\u00a0metro\u00a0station, at\u00a0the\u00a0Small\u00a0Ring\u00a0Road\u00a0junction'
      },
      count: {
        title: 'Until the wedding',
        done: 'Today is our wedding day!',
        d: ['day', 'days'],
        h: ['hour', 'hours'],
        m: ['minute', 'minutes'],
        s: ['second', 'seconds']
      },
      venue: {
        title: 'When and where',
        mapTitle: 'Venue on the map',
        gmaps: 'Open in Google Maps',
        ymaps: 'Open in Yandex Maps'
      },
      lang: { label: 'Language' },
      music: { label: 'Music' },
      footer: { line: 'We look forward to celebrating with you.' }
    }
  }
};
