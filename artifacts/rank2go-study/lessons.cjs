module.exports = ({ p, h, note, list, table, steps, flow, cols, code, source }) => {
    const pages = [];
    const add = (section, title, body, className = '') => pages.push({ section, title, body, className });
    const ref = ids => `<p class="small">Teknik kaynak: ${ids.map(id => `<a href="#ref-${id}">[${id}]</a>`).join(' · ')}. Kod açıklamaları Rank2Go projesinin mevcut uygulamasına dayanır.</p>`;
    const takeaway = text => note('AKLINDA KALSIN', text, 'green');

    add('Çalışma rehberi', 'Backend<br>Ders Notları', `
        <span class="cover-badge">Rank2Go PROJESİ ÜZERİNDEN</span>
        <div class="subtitle">Eş zamanlı satın alma, güvenli oturumlar ve gerçek zamanlı bağlantılar.</div>
        <div class="spectrum"><span style="background:#569cd6"></span><span style="background:#dcdcaa"></span><span style="background:#c586c0"></span><span style="background:#6a9955"></span><span style="background:#4ec9b0"></span></div>
        ${p('Her derste aynı sırayı izle: <b>temel kavram → projedeki hata → olası sonuç → çözüm kodu → kodun gerekçesi.</b>')}
        <div class="cover-grid"><div><b>01–02</b>Atomik işlemler · güvenli yanıtlar</div><div><b>03–04</b>Sipariş durumları · socket mantığı</div><div><b>05–06</b>Promise ve session · CORS / CSRF</div></div>
        ${note('Bu belgenin kapsamı', 'Sohbette ders PDF’ine eklenmesini istediğin konular işlendi. Genel hata dökümü yerine, aynı proje üzerinde neden–sonuç ilişkisi kuran bir çalışma kitabı hazırlandı.')}
        ${p('<span class="small">Kod tabanı: Express 4 · Mongoose 8.7.2 · Socket.IO 4.8.1 · express-session 1.18.1<br>Hazırlanma tarihi: 02 Aralık 2026</span>')}
    `, 'cover');

    add('Çalışma rehberi', 'Nasıl çalışmalısın?', `
        ${p('Kodları ezberlemek yerine her örnek için şu soruyu sor: <b>Bu satır çıkarılırsa hangi garanti kaybolur?</b> Sonra kodu kapatıp örnek senaryoyu kendi cümlelerinle anlat.')}
        <div class="toc">${table(['Ders', 'İçerik', 'Sayfa'], [
            ['<a href="#sayfa-3">01 · Aynı anda satın alma</a>', 'Race condition, atomic update, transaction, rollback', '03–09'],
            ['<a href="#sayfa-10">02 · Güvenli API yanıtı</a>', 'Parola hash’i, select, DTO ve allowlist', '10–11'],
            ['<a href="#sayfa-12">03 · Sipariş durumları</a>', 'Yetki, koşullu geçiş, idempotence', '12–14'],
            ['<a href="#sayfa-15">04 · Socket ve presence</a>', 'Kimlik, çoklu sekme, closure, sıralı yazma', '15–20'],
            ['<a href="#sayfa-21">05 · Session ve Promise</a>', 'Callback, resolve/reject, regenerate, save', '21–24'],
            ['<a href="#sayfa-25">06 · CORS ve CSRF</a>', 'Origin, çerez, GET/POST, socket kaynağı', '25–29'],
            ['<a href="#sayfa-30">Kendini dene</a>', 'Sorular, çözümler ve kaynaklar', '30–32'],
        ])}</div>
        ${table(['Kod etiketini nasıl okumalı?', 'Anlamı'], [
            ['GÜNCEL KOD', 'Dosyadan alınan gerçek bölüm. İçe aktarımlar veya çevreleyen controller gösterilmeyebilir.'],
            ['KISALTILMIŞ GÜNCEL AKIŞ', 'Mevcut davranışı anlatır; tekrar eden alanlar ve kontroller okunabilirlik için çıkarılmıştır.'],
            ['HATALI / ÖĞRETİCİ ÖRNEK', 'Problemi göstermek için yazılmıştır; çalıştırılacak çözüm olarak kullanma.'],
        ])}
        ${note('Okuma anahtarı', '<span style="color:#569cd6">Mavi: anahtar sözcükler</span> · <span style="color:#dcdcaa">sarı: fonksiyonlar</span> · <span style="color:#c586c0">mor: akış / await</span> · <span style="color:#6a9955">yeşil: yorumlar</span> · <span style="color:#ce9178">turuncu: metinler</span>. Kod renkleri VS Code Dark+ paletine göre düzenlendi.')}
    `);

    add('01 / Atomik işlem ve transaction', 'Son ürünü iki kişi alırsa', `
        ${p('İlanda <b>1 adet</b> ürün kaldığını düşün. A ve B farklı tarayıcılardan aynı anda satın alma isteği gönderiyor. İstekler birbirinden bağımsız ilerlediği için, ikisi de stok değişmeden önce aynı değeri okuyabilir.')}
        ${table(['Sıra', 'A isteği', 'B isteği', 'Veritabanı'], [
            ['1', 'Stoku okur: 1', '—', 'stok = 1'],
            ['2', '—', 'Stoku okur: 1', 'stok = 1'],
            ['3', '“Yeterli” der, sipariş oluşturur', '—', 'A siparişi var'],
            ['4', '—', '“Yeterli” der, sipariş oluşturur', 'A ve B siparişi var'],
            ['5', 'Stoku 0 kaydeder', 'Stoku 0 kaydeder', 'stok = 0, iki sipariş'],
        ])}
        ${code(`const offer = await Offer.findById(offerId);
if (offer.stock >= quantity) {
    await Order.create({ buyerId, quantity });
    offer.stock -= quantity;
    await offer.save();
}`, 'HATALI ÖRNEK · okuma, kontrol ve yazma ayrı adımlar')}
        ${p('Bu sonuca <em>race condition</em>, yani yarış durumu denir. Sonuç, isteklerin hangi sırayla araya girdiğine bağlıdır. Son stok değeri 0 göründüğünden sadece “stok negatif mi?” kontrolü bu hatayı yakalamaz.')}
        ${takeaway('Sorun await eksikliği değildir. Her istek kendi içinde sıralı çalışsa bile iki ayrı isteğin adımları iç içe geçebilir.')}
    `);

    add('01 / Atomik işlem ve transaction', '“Atomik” ne demek?', `
        ${p('<b>Atomik işlem</b>, dışarıdan tek bir bütün olarak görülen işlemdir. Satın alma örneğinde istediğimiz bütünlük: “stok yeterliyse azalt” kararının, o stok değişimiyle aynı veritabanı işlemi içinde verilmesidir. MongoDB’de tek belge yazımı atomiktir. <a href="#ref-1">[1]</a>')}
        ${flow(['Koşulu kontrol et', 'Aynı işlemde azalt', 'Sonucu döndür'])}
        ${cols(
            h('Ayrı adımlar') + p('Önce 1 değerini uygulamaya alırsın. Daha sonra 0 değerini geri yazarsın. Bu arada başka istek de eski 1 değerini kullanabilir.'),
            h('Koşullu güncelleme') + p('“Şu anda stok en az 1 ise 1 azalt” komutunu gönderirsin. Kazanan işlemden sonra koşul diğer istek için artık sağlanmaz.')
        )}
        ${table(['Yanılgı', 'Doğru yorum'], [
            ['“save() kullanırsam hiçbir atomiklik yok.”', 'Tek yazım atomik olabilir; önceki okuma + karar + sonradan yazma dizisi tek bir atomik işleme dönüşmez.'],
            ['“Node.js tek thread; yarış olmaz.”', 'Veritabanı beklemeleri sırasında başka HTTP istekleri ilerleyebilir. Birden fazla sunucu süreci de olabilir.'],
            ['“Butonu devre dışı bırakırsam yeter.”', 'Başka kullanıcı, sekme veya doğrudan API isteği aynı kaynağı değiştirebilir.'],
        ])}
        ${takeaway('Satın alma hakkını kazandıran koşulu veritabanındaki güncellemenin filtresine koy.')}
        ${ref([1])}
    `);

    add('01 / Atomik işlem ve transaction', 'Koşul + azaltma: tek komut', `
        ${code(`const boughtOffer = await offerModel.findOneAndUpdate(
    {
        _id: offerId,
        active: true,
        sellerId: { $ne: buyerId },
        stock: { $gte: quantity },
    },
    { $inc: { stock: -quantity } },
    { new: true, session },
);

if (!boughtOffer) {
    throw createHttpError(409, "Offer unavailable");
}`, 'KISALTILMIŞ GÜNCEL AKIŞ · offersC.ts / createSoldOffer', [6, 8, 9])}
        ${table(['Parça', 'Görevi'], [
            ['_id + active', 'Doğru ve satışa açık ilanı hedefler.'],
            ['$ne', 'Satıcının kendisinden satın alma yapmasını önler.'],
            ['$gte', 'O anki stok, istenen miktara eşit veya büyük olmalı.'],
            ['$inc', 'Değeri veritabanında mevcut stok üzerinden azaltır.'],
            ['new: true', 'İşlemden sonraki belgeyi döndürür; kalan stok bu belgede bulunur.'],
            ['session', 'Bu güncellemeyi birazdan göreceğimiz transaction’a dahil eder.'],
        ])}
        ${p('Stok 1 ve miktar 1 ise A işlemi stoku 0 yapar. B’nin güncellemesi artık <em>stock ≥ 1</em> koşulunu sağlayamaz. Eşleşme yoksa sonuç null olur.')}
        ${note('null her zaman “stok bitti” demek değildir', 'İlan silinmiş, pasifleşmiş veya kullanıcının kendi ilanı olabilir. Bu yüzden API ortak bir “ilan kullanılamıyor / stok yetersiz” yanıtı döndürüyor.', 'yellow')}
    `, 'compact');

    add('01 / Atomik işlem ve transaction', 'Neden transaction da var?', `
        ${p('Atomik stok azaltma, tek ilandaki yarışı çözer. Fakat satın alma iki kalıcı değişiklik içerir: <b>ilanda stok azalacak</b> ve <b>sipariş oluşacak</b>. İkinci işlem başarısız olursa tek başına stok komutu ilk değişikliği geri almaz.')}
        ${table(['Transaction yoksa', 'Olası sonuç'], [
            ['Stok azalır → sipariş kaydı hata verir', 'Ürün ayrılmış görünür, karşılığında sipariş yoktur.'],
            ['Sipariş oluşur → stok yazımı hata verir', 'Sipariş vardır, ürün hâlâ satılabilir görünür.'],
            ['Hatalı telafiyle “stoku geri ekle” yapılır', 'Eş zamanlı başka işlemlerle yeni tutarsızlıklar doğabilir.'],
        ])}
        ${flow(['Transaction başlar', 'Stok + sipariş', 'Commit / abort'])}
        ${h('Dört temel kavram: ACID')}
        ${table(['Kavram', 'Bu projedeki anlamı'], [
            ['Atomicity · bütünlük', 'Birlikte yapılan yazımlar topluca kalıcı olur veya abort ile geri alınır.'],
            ['Consistency · tutarlılık', '“Sipariş varsa karşılık gelen stok düşümü de olmalı” gibi uygulama kurallarını korursun. Kuralları kodun tanımlar.'],
            ['Isolation · yalıtım', 'Eş zamanlı işlemler belirli görünürlük/çatışma kurallarıyla yürür. Bütün yarışları otomatik olarak çözmez.'],
            ['Durability · kalıcılık', 'Başarılı commit’in kalıcılığı veritabanının yapılandırılmış yazma garantileriyle sağlanır.'],
        ])}
        ${takeaway('Atomik koşullu güncelleme kimin stok alabildiğini belirler; transaction ilişkili kayıtların birlikte tamamlanmasını sağlar.')}
        ${ref([1, 2])}
    `, 'compact');

    add('01 / Atomik işlem ve transaction', 'Session ile aynı işleme bağla', `
        ${code(`const newSoldOffer = await offerModel.db.transaction(
    async (session) => {
        const offer = await offerModel.findOneAndUpdate(
            {
                _id: offerId,
                active: true,
                sellerId: { $ne: buyerId },
                stock: { $gte: quantity },
            },
            { $inc: { stock: -quantity } },
            { new: true, session },
        );

        if (!offer) {
            throw createHttpError(409, "Offer unavailable");
        }

        // Sipariş oluşturma bir sonraki sayfada.
        return await createOrderInSession(offer, session);
    },
    { readPreference: "primary" },
);`, 'ÖĞRETİCİ SADELEŞTİRME · createOrderInSession açıklayıcı yer tutucudur')}
        ${steps([
            '<b>transaction(callback)</b> bir işlem sınırı açar. Callback’in başarıyla tamamlanması commit akışına götürür; fırlatılan hata abort akışına gider.',
            '<b>session</b> değişkeni MongoDB ClientSession nesnesidir. İlgili sorgulara aynı nesne gönderilir.',
            '<b>await transaction(...)</b>, controller’ın işlem tamamlanmadan başarı yanıtı vermesini engeller.',
        ])}
        ${note('İki ayrı “session” var', 'Buradaki MongoDB session, kullanıcının req.session oturumu değildir. Biri veritabanı işlemlerini gruplar; diğeri HTTP kullanıcısının giriş bilgisini taşır.', 'purple')}
        ${ref([2])}
    `, 'compact');

    add('01 / Atomik işlem ve transaction', 'Sipariş ve stok birlikte kalıcı', `
        ${code(`const [order] = await soldOfferModel.create([{
    buyerId,
    quantity,
    sellerId: boughtOffer.sellerId,
    title: boughtOffer.title,
    currency: boughtOffer.currency,
    unitPrice: boughtOffer.price,
    totalAmount: boughtOffer.price * quantity,
    // Diğer ürün alanları da veritabanından alınır.
    offerCredentials: [],
}], { session });

await markOfferForSearchSync(
    boughtOffer._id,
    boughtOffer.serviceName,
    session,
);
return order;`, 'KISALTILMIŞ GÜNCEL AKIŞ · aynı transaction callback’i içinde', [11, 16])}
        ${p('İstekten satıcı, fiyat veya toplam tutarı güvenilir kabul etmiyoruz. Kullanıcının gönderdiği bilgi, hangi ürünü kaç adet istediğini belirtir; siparişin fiyat ve satıcı bilgisi veritabanındaki ilandan alınır.')}
        ${table(['Adım', 'Başarılıysa', 'Hata varsa'], [
            ['Koşullu stok azaltma', 'İşlem içinde stok değişir', '409; sipariş oluşmaz'],
            ['Sipariş oluşturma', 'Aynı session’da sipariş yazılır', 'Stok değişikliği de geri alınır'],
            ['Arama görevi kaydı', 'Senkronizasyon isteği de saklanır', 'Sipariş ve stok da abort edilir'],
            ['Commit', 'Yazımlar birlikte kalıcı olur', 'Başarı cevabı gönderilmez'],
        ])}
        ${takeaway('Bir yazıma session vermeyi unutursan, o yazımın aynı transaction’ın rollback garantisine dahil olduğunu varsayamazsın.')}
    `, 'compact');

    add('01 / Atomik işlem ve transaction', 'Retry, bildirim ve sınırlar', `
        ${p('Mongoose transaction yardımcısı bazı geçici hata durumlarında callback’i yeniden çalıştırabilir. Bu nedenle callback içindeki kodun tekrar çalışabileceğini düşünerek yazılması gerekir. <a href="#ref-2">[2]</a>')}
        ${code(`const order = await db.transaction(async (session) => {
    // Veritabanı işlemleri, aynı session ile.
    return await saveOrder(session);
});

// Transaction tamamlandıktan sonra:
io.to(sellerSockets).emit("orderCreated", order);
res.status(200).json(order);`, 'ÖĞRETİCİ ÖRNEK · dış etkilerin yeri')}
        ${list([
            '<b>Callback içinde e-posta veya socket bildirimi:</b> retry olursa aynı dış etki birden fazla kez oluşabilir.',
            '<b>Commit’ten sonra bildirim:</b> geri alınmış bir satış için bildirim üretme riskini azaltır. Fakat commit sonrası süreç çökerse bildirim kaçabilir; tek başına teslim garantisi vermez.',
            '<b>Promise.all:</b> işlemleri beklemeye yarar; rollback sağlamaz. Aynı transaction içinde paralel işlemler Mongoose tarafından desteklenen kullanım değildir.',
            '<b>Altyapı:</b> çok belgeli transaction için MongoDB replica set veya uygun sharded cluster gerekir; standalone kurulum yeterli değildir.',
        ])}
        ${note('Transaction ile HTTP tekrarını karıştırma', 'İstemci başarı cevabını alamayıp satın alma isteğini yeniden gönderirse, stok varsa ikinci sipariş oluşabilir. Transaction, satın alma isteğine kendiliğinden idempotency key eklemez. Sipariş durum güncellemesindeki tekrar korumasını 14. sayfada ayrıca göreceğiz.', 'yellow')}
        ${ref([1, 2])}
    `, 'compact');

    add('02 / Güvenli API yanıtları', 'Parola hash’i neden dönmemeli?', `
        ${p('Kullanıcı modelindeki parola alanı <em>select: false</em> ile normal sorgularda gizleniyor. Fakat giriş sırasında bcrypt karşılaştırması yapmak için bu alanı özellikle seçiyoruz. Kayıt sırasında oluşturulan yeni belge de hash’i bellekte taşıyor.')}
        ${code(`const user = await UserModel.findOne({ username })
    .select("+password +email")
    .exec();

const passwordMatch = await bcrypt.compare(
    password,
    user.password,
);

// Hatalı yanıt örneği:
res.json(user);`, 'HATALI ÖRNEK · doğrulama için okunan alan yanıtla sızabilir')}
        ${p('<b>Hash düz parola değildir</b>; yine de gizli tutulması gereken kimlik doğrulama verisidir. Ele geçirilmesi, saldırgana tahminlerini sunucunun giriş limitlerinden bağımsız deneme fırsatı verebilir. Bcrypt maliyeti bu denemeleri zorlaştırır; hash’i herkese açmayı güvenli hale getirmez. <a href="#ref-10">[10]</a>')}
        ${table(['Veri', 'Nerede gerekli?', 'Tarayıcıya dönmeli mi?'], [
            ['Kullanıcının yazdığı parola', 'Giriş/kayıt isteği ve sunucudaki doğrulama', 'Yanıtta hayır'],
            ['Saklanan parola hash’i', 'Sunucuda bcrypt.compare için', 'Hayır'],
            ['Kullanıcı adı ve izin verilen profil alanları', 'Arayüzün kullanıcıyı göstermesi için', 'Gerektiği kadar'],
        ])}
        ${takeaway('Veritabanından hangi alanların okunduğu ile API yanıtında hangi alanların yayımlandığı iki ayrı karardır.')}
    `);

    add('02 / Güvenli API yanıtları', 'DTO: yanıtı kendin tanımla', `
        ${code(source('backend/src/controllers/usersC.ts', 'function toAuthenticatedUserResponse(', 'export const GetloggedInUser:'), 'GÜNCEL KOD · usersC.ts / güvenli yanıt nesnesi')}
        ${p('Bu fonksiyon bir <b>DTO</b> üretir: dışarıya aktarılacak veri biçimi. Belgenin tamamını göndermek yerine, yanıtın sahip olabileceği alanları açıkça sayar. Bu yaklaşıma <em>allowlist</em>, yani izin verilen alanlar listesi denir.')}
        ${code(`await establishUserSession(req, user._id);
res.status(200).json(toAuthenticatedUserResponse(user));`, 'GÜNCEL AKIŞ · login ve signup aynı yanıt yardımcısını kullanır')}
        ${list([
            '<b>Neden sadece delete user.password değil?</b> Yeni bir hassas alan eklenince onu silmeyi unutabilirsin. Allowlist’e eklenmeyen yeni alan kendiliğinden yayımlanmaz.',
            '<b>Neden select: false tek başına yetmez?</b> Girişte +password ile özellikle açılan alan ve create() sonucundaki belge farklı davranış gösterebilir.',
            '<b>role dönmesi yetki verir mi?</b> Hayır. Yetkiyi sunucu, güvenilir oturum ve veritabanındaki rol üzerinden kontrol eder. Tarayıcının rol yazması yetki kazanmak değildir.',
        ])}
        ${note('DTO kullanım bağlamına özeldir', 'Bu yardımcı giriş yapan kullanıcının kendi yanıtı içindir; email içerir. Herkese açık profil veya değerlendirme API’si için daha dar bir DTO gerekir.', 'purple')}
    `, 'compact');

    add('03 / Sipariş durumları', 'Sipariş bir durum makinesidir', `
        ${p('Bir siparişin stage alanı, gelişigüzel yazılacak metin değildir. Her durumdan hangi duruma geçilebildiği ve bu geçişi kimin yapabildiği belirli olmalıdır. Aksi halde kullanıcı, arayüzde düğmesi bulunmasa bile doğrudan API isteğiyle adımları atlayabilir.')}
        ${table(['Mevcut durum', 'İstenen durum', 'Yetkili taraf'], [
            ['pending', 'preparing', 'Satıcı'],
            ['preparing', 'ready', 'Satıcı'],
            ['ready', 'viewed', 'Alıcı'],
            ['viewed', 'confirmed', 'Alıcı'],
            ['confirmed', 'canceled', 'Alıcı'],
        ])}
        ${code(`const transitions = {
    preparing: { from: "pending", actor: "sellerId" },
    ready: { from: "preparing", actor: "sellerId" },
    viewed: { from: "ready", actor: "buyerId" },
    confirmed: { from: "viewed", actor: "buyerId" },
    canceled: { from: "confirmed", actor: "buyerId" },
} as const;`, 'GÜNCEL KOD · offersC.ts / setSoldOfferStage')}
        ${p('Bu tablo, mevcut projenin izin verdiği kullanıcı geçişlerini gösterir. <b>completed</b>, ayrı admin kontrollü tamamlama işlemiyle yönetilir. Hesap ilanları için onay sonrası 14 gün kuralı, diğer hizmetler için ayrı tamamlama koşulu vardır.')}
        ${note('Mevcut davranışın sınırı', 'Kullanıcının confirmed → canceled geçişinde bu tabloda ayrıca 14 gün filtresi yoktur. “Tamamlama işlemindeki 14 gün koşulu” ile “her iptal isteğinde süre kontrolü” aynı uygulama değildir. Bu tablo, süresiz iade politikası önerisi olarak okunmamalı.', 'yellow')}
    `, 'compact');

    add('03 / Sipariş durumları', 'Yetki ve durum aynı filtrede', `
        ${code(`const transition = transitions[stage];
const ownerFilter = {
    _id: soldOfferId,
    [transition.actor]: userId,
};

const updated = await soldOfferModel.findOneAndUpdate(
    { ...ownerFilter, stage: transition.from },
    { $set: changes },
    { new: true, runValidators: true },
).exec();`, 'KISALTILMIŞ GÜNCEL AKIŞ · koşullu stage güncellemesi', [4, 8])}
        ${p('<em>[transition.actor]</em> hesaplanan alan adıdır. Geçiş satıcıya aitse sorguda sellerId, alıcıya aitse buyerId kullanılır. userId, istemcinin gönderdiği kullanıcı kimliğinden değil sunucu oturumundan gelir.')}
        ${steps([
            '<b>Kim?</b> Siparişin yetkili alıcısı veya satıcısı olmalı.',
            '<b>Ne zaman?</b> Sipariş hâlâ beklenen önceki durumda olmalı.',
            '<b>Ne değişecek?</b> İzin verilen stage ve ilgili seen/confirmedAt alanları güncellenir.',
        ])}
        ${p('İki istek de pending durumunu hazırlamaya geçirmek isterse, ilk işlemden sonra ikinci isteğin stage: pending koşulu artık eşleşmez. Önceden belgeyi okuyup daha sonra kaydetmekteki yarış burada da aynı ilkeyle çözülür.')}
        ${table(['Yanıt', 'Bu controller’daki anlamı'], [
            ['401', 'Giriş yapılmamış.'],
            ['400', 'Kimlik biçimi veya istenen stage geçersiz.'],
            ['404', 'Sipariş yok veya ilgili işlem için bu kullanıcıya ait değil.'],
            ['409', 'Sipariş durumu değişmiş ya da geçiş bu durumda izinli değil.'],
        ])}
    `);

    add('03 / Sipariş durumları', 'Tekrar istek: idempotence', `
        ${p('Kullanıcı düğmeye iki kez basabilir veya ağ hatası sonrası aynı isteği tekrar gönderebilir. <b>İdempotent davranış</b>, aynı hedefe tekrar yapılan isteğin yeni bir değişiklik veya ek yan etki üretmemesidir.')}
        ${code(`if (!updated) {
    const current = await soldOfferModel
        .findOne(ownerFilter).exec();

    if (!current) {
        throw createHttpError(404, "Order not found");
    }
    if (current.stage === stage) {
        res.status(200).json(current);
        return;
    }
    throw createHttpError(409, "Transition not allowed");
}`, 'KISALTILMIŞ GÜNCEL AKIŞ · güncelleme eşleşmezse ikinci kontrol')}
        ${table(['İstek', 'Beklenen davranış'], [
            ['viewed → confirmed ilk çağrı', 'Stage değişir, confirmedAt ilk kez yazılır.'],
            ['confirmed hedefi aynı kullanıcıdan yeniden gelir', 'Mevcut sipariş döner; tarih ve bildirim yeniden üretilmez.'],
            ['canceled → preparing isteği', 'Eski adımlara geri açılmaz; 409 döner.'],
        ])}
        ${p('Tekrar kontrolünde de <b>ownerFilter</b> korunur. Sadece “bu kimlikte sipariş var mı?” diye bakmak, yetkisiz kullanıcının başka siparişin bilgisini almasına yol açabilir.')}
        ${takeaway('Aynı sonucun tekrar dönmesi güvenlidir. Aynı tarihin yeniden yazılması veya aynı bildirimin yeniden gönderilmesi ayrı yan etkilerdir.')}
    `);

    add('04 / Socket ve presence', 'HTTP, WebSocket, Socket.IO', `
        ${p('HTTP’de tarayıcı bir istek gönderir, sunucu yanıtlar. Socket bağlantısında ise bağlantı açık tutulur; sunucu, yeni bildirim geldiğinde tarayıcının tekrar sorgulamasını beklemeden olay gönderebilir.')}
        ${flow(['Tarayıcı', 'Açık bağlantı', 'Sunucu'])}
        ${table(['Kavram', 'Görevi'], [
            ['WebSocket', 'İki yönlü iletişim sağlayan taşıma protokolü.'],
            ['Socket.IO', 'Olay isimleri, bağlantı yönetimi ve yeniden bağlanma gibi özellikleri olan bir kütüphane/protokol katmanı. Düz WebSocket istemcisiyle aynı değildir.'],
            ['Handshake', 'Bağlantı kurulurken yapılan ilk anlaşma ve kimlik doğrulama aşaması.'],
            ['socket.id', 'Bir bağlantının kimliği. Yeniden bağlantıda değişebilir.'],
            ['userId', 'Kullanıcının veritabanı kimliği. Birden fazla bağlantıya sahip olabilir.'],
            ['Session ID', 'Giriş oturumunun kimliği. Aynı oturumu birden fazla sekme kullanabilir.'],
            ['Presence', 'Kullanıcının aktif bağlantılarına göre çevrimiçi görünme durumu.'],
        ])}
        ${code(`io.to(socketId).emit("newMessageNotification", {
    conversationId,
});

socket.on("newMessageNotification", (data) => {
    // Arayüzde ilgili konuşmayı güncelle.
});`, 'ÖĞRETİCİ ÖRNEK · olay adı ve veri akışı')}
        ${takeaway('Bir kullanıcı = bir socket varsayımı, ikinci sekme açıldığında bozulur.')}
        ${ref([4])}
    `);

    add('04 / Socket ve presence', 'İstemcinin iddiasına güvenme', `
        ${p('İstemci auth.userId alanına istediği değeri yazabilir. Bu değer tek başına kimlik kanıtı değildir. Sunucu, bağlantı isteğindeki session çerezinden çözülen kullanıcıyı esas alır; istemcinin iddiasıyla eşleşmesini kontrol eder.')}
        ${code(`io.engine.use(Session as any);

io.use((socket, next) => {
    void getSocketUserId(socket).then(userId => {
        if (!userId || userId !== socket.handshake.auth.userId) {
            next(new Error("Authentication failed"));
            return;
        }
        socket.data.userId = userId;
        next();
    }).catch(() => next(new Error("Authentication failed")));
});`, 'KISALTILMIŞ GÜNCEL AKIŞ · server.ts / socket doğrulaması')}
        ${steps([
            '<b>Session middleware’i</b> Engine.IO isteğinde çalışır; çerezi yorumlamak için HTTP’deki oturum mekanizması paylaşılır.',
            '<b>getSocketUserId</b> oturumu depodan yeniden yükler; bulunamayan veya süresi dolmuş oturumu reddeder.',
            '<b>socket.data.userId</b> başarılı kontrolden sonra sunucunun belirlediği kimliği taşır. Presence kaydı bu kimlikle tutulur.',
        ])}
        ${note('Kimlik doğrulama ile işlem yetkisi farklıdır', 'Bir kullanıcı olarak bağlanabilmek, her konuşmaya veya siparişe erişebilmek anlamına gelmez. Olayın hedefi ve ilgili kaydın katılımcıları da kontrol edilmelidir.', 'purple')}
        ${ref([4, 8])}
    `);

    add('04 / Socket ve presence', 'Closure neden eski listeyi tutar?', `
        ${p('Bir fonksiyon, oluşturulduğu dış kapsamdaki değişkenlere erişebilir. Buna closure denir. Socket’in disconnect callback’i de bağlantı kurulurken oluşturulur. O anda üretilen bir diziye bağlanırsa, sonraki sekmelerin eklediği diziyi kendiliğinden öğrenmez. <a href="#ref-11">[11]</a>')}
        ${code(`const newSockets = [...oldSockets, socket.id];
userSocketMap.set(userId, newSockets);

socket.on("disconnect", () => {
    // Bu dizi, o bağlantı kurulurken oluşturuldu.
    const remaining = newSockets.filter(id => id !== socket.id);
    userSocketMap.set(userId, remaining);
});`, 'HATALI ÖĞRETİCİ ÖRNEK · yakalanmış eski dizi')}
        ${table(['Olay', 'Map’in güncel değeri', 'A callback’inin tuttuğu dizi'], [
            ['A sekmesi açılır', '[A]', '[A]'],
            ['B sekmesi açılır', '[A, B]', '[A]'],
            ['A kapanır', 'Doğru sonuç [B] olmalı', 'Eski [A] listesinden [] üretir'],
        ])}
        ${p('Diziyi const yapmak bu sorunu çözmez. const değişkenin yeniden atanmasını kısıtlar; başka yerde yeni bir dizi oluşturulup Map’e yazılmasını engellemez. Sorun callback’in hangi diziyi kullandığıdır.')}
        ${takeaway('Disconnect gerçekleştiği anda Map’ten güncel bağlantı listesini oku; bağlantı anında yakalanmış listeyi kullanma.')}
    `);

    add('04 / Socket ve presence', 'Çoklu sekme için doğru kayıt', `
        ${code(`const userId = socket.data.userId;
const oldSockets = userSocketMap.get(userId) || [];
userSocketMap.set(userId, [...oldSockets, socket.id]);
savePresence(userId, true);

socket.on("disconnect", () => {
    const remaining = (userSocketMap.get(userId) ?? [])
        .filter(id => id !== socket.id);

    if (remaining.length > 0) {
        userSocketMap.set(userId, remaining);
    } else {
        userSocketMap.delete(userId);
    }

    savePresence(userId, remaining.length > 0);
});`, 'KISALTILMIŞ GÜNCEL AKIŞ · timer temizliği bu örnekte çıkarıldı', [7, 16])}
        ${table(['Örnek', 'Kalan bağlantı', 'online'], [
            ['A ve B açıkken A kapanır', '[B]', 'true'],
            ['Son sekme B de kapanır', '[]', 'false'],
            ['Telefon bağlantısı hâlâ açık', '[telefon]', 'true'],
        ])}
        ${p('Map’in değeri, <em>userId → socketId[]</em> biçimindedir. Son bağlantı kapandığında online false, lastOnline yeni tarih ve writingTo null olarak kaydedilir. Başka aktif bağlantı varsa kullanıcı çevrimiçi kalır.')}
        ${note('Sunucudan HTTP isteğiyle durum değiştirmek gerekmiyor', 'Bağlantıyı gören sunucu, presence güncellemesini doğrudan yapar. Böylece istemcinin istediği bir kullanıcı kimliğiyle başka kişiyi online/offline ilan etmesine dayanan model kaldırılmış olur.')}
    `, 'compact');

    add('04 / Socket ve presence', 'Yazmalar ters sırada biterse', `
        ${p('Güncel Map’i kullanmak bellek içindeki listeyi düzeltir. Veritabanı yazmaları ise asenkron çalışır. Son sekme kapanırken başlayan offline yazması yavaş kalır, yeni bağlantının online yazmasından sonra tamamlanırsa son kayıt yanlışlıkla offline olabilir.')}
        ${flow(['Eski bağlantı kapanır', 'Yeni bağlantı gelir', 'DB yazmaları sıraya girer'])}
        ${code(source('backend/src/server.ts', 'function savePresence(', 'mongoose.connect('), 'GÜNCEL KOD · server.ts / kullanıcı başına Promise zinciri')}
        ${p('<b>previous.then(...)</b> aynı kullanıcının yeni yazmasını önceki yazmanın arkasına bağlar. Diğer kullanıcılar farklı Map anahtarları kullandığı için birbirlerini gereksiz yere bekletmez. Hata yakalanır; zincir kalıcı rejected durumda bırakılmaz.')}
        ${p('Temizlikteki <em>presenceWrites.get(userId) === pending</em> kontrolü, biten eski Promise’in daha sonra eklenmiş yeni kuyruğun kaydını silmesini önler. Sıralama son yazmanın doğru sırada yürütülmesini sağlar; MongoDB hatasında başarılı kayıt garantisi vermez.')}
        ${takeaway('Bellekte doğru karar vermek ile bu kararları veritabanına doğru sırada yazmak iki ayrı problemdir.')}
    `, 'compact');

    add('04 / Socket ve presence', 'Yeniden başlama ve sınırlar', `
        ${p('userSocketMap ve Promise zincirleri RAM’dedir. Sunucu kapanınca kaybolurlar. MongoDB’deki online alanı ise kalıcıdır. Önceki süreç aniden durmuşsa veritabanında çevrimiçi kalan kayıtlar, yeni süreçte hiçbir socket’i olmayan kullanıcıları temsil edebilir.')}
        ${code(`await UserModel.updateMany(
    { online: true },
    { $set: {
        online: false,
        lastOnline: new Date(),
        writingTo: null,
    } },
).exec();

// Temizlik bittikten sonra bağlantı kabul et.
server.listen(port);`, 'KISALTILMIŞ GÜNCEL AKIŞ · açılış temizliği')}
        ${table(['Durum', 'Mevcut yaklaşım'], [
            ['Tek backend süreci', 'Bir Map bütün bağlantıları görür; açılış temizliği bu varsayıma uygundur.'],
            ['Birden fazla backend süreci', 'Her sürecin Map’i farklıdır. Birinin başlarken herkesi offline yapması diğerinin aktif kullanıcılarını yanlış etkiler.'],
            ['Redis adapter eklemek', 'Socket mesajlarının süreçler arasında yönlenmesine yardım eder; uygulamadaki presence sayacı ve session iptalini tek başına tasarlamaz.'],
            ['Bağlantı koptuğu an', 'Sunucu kopmayı algıladığında disconnect çalışır. Ağ kopmasını algılamanın gecikmesi olabilir.'],
        ])}
        ${note('lastOnline neyi gösteriyor?', 'Yeniden başlama temizliğinde yazılan tarih, gerçek kullanıcının son etkinlik anı değil, sunucunun temizliği yaptığı andır. Kesin son etkinlik ölçümü için ayrı bir kayıt yaklaşımı gerekir.', 'yellow')}
    `);

    add('05 / Session ve Promise', 'Çerez ile kullanıcı oturumu', `
        ${p('Giriş yaptıktan sonra tarayıcı, sonraki her istekte parolayı yeniden göndermek zorunda değildir. Bu projede sunucu bir oturum tutar; tarayıcıda oturumu işaret eden bir çerez bulunur. Varsayılan çerez adı <em>connect.sid</em> olur. <a href="#ref-3">[3]</a>')}
        ${flow(['Tarayıcı: session çerezi', 'Sunucu: session deposu', 'userId ile kullanıcı'])}
        ${table(['Alan / yöntem', 'Anlamı'], [
            ['req.sessionID', 'HTTP oturumunun kimliği. Kullanıcı kimliğiyle aynı değildir.'],
            ['req.session.userId', 'Giriş sonrası oturuma bağlanan kullanıcı kimliği.'],
            ['regenerate(callback)', 'Oturum kimliğini yeniler; yeni session nesnesiyle devam edilir.'],
            ['save(callback)', 'Oturumu depoya yazar; tamamlanma sonucu callback’e gelir.'],
            ['reload(callback)', 'Oturumu depodan yeniden yükler. Socket’te eski oturum bilgisini yeniden doğrulamak için kullanılır.'],
            ['destroy(callback)', 'Oturumu depodan silmeyi ister. Tarayıcı çerezi ayrıca temizlenir.'],
        ])}
        ${p('Aynı tarayıcıdaki sekmeler çoğunlukla aynı çerezi paylaşır. Telefon veya farklı tarayıcı ise aynı kullanıcı adına ayrı session kimliği taşıyabilir. Bu yüzden logout işleminde userId yerine çıkış yapılan sessionId’ye göre socket kapatıyoruz.')}
        ${note('Oturum kimliği gizli tutulur', 'Session ID’yi loglara veya URL’ye yazmak, oturumun kötüye kullanım riskini artırır. Bu projede session nesnesini ve kimliğini yazdıran debug logları kaldırıldı.', 'purple')}
        ${ref([3, 8])}
    `);

    add('05 / Session ve Promise', 'Callback’i Promise’e çevirmek', `
        ${p('Callback, bir işlem bittiğinde çağrılan fonksiyondur. Promise ise ileride sonuçlanacak işi temsil eder: <b>pending</b> bekler, <b>fulfilled</b> başarıyla sonuçlanır, <b>rejected</b> hata taşır. await, Promise sonuçlanana kadar o async fonksiyonun devamını bekletir; tüm sunucuyu durdurmaz. <a href="#ref-5">[5]</a> <a href="#ref-6">[6]</a>')}
        ${code(`await new Promise<void>((resolve, reject) => {
    req.session.save(error => {
        if (error) {
            reject(error);
            return;
        }
        resolve();
    });
});

// save callback'i başarıyla bittikten sonra çalışır.
res.status(200).json(userDto);`, 'ÖĞRETİCİ ÖRNEK · callback → Promise köprüsü')}
        ${table(['Parça', 'Görevi'], [
            ['new Promise&lt;void&gt;', 'Başarıda bir veri döndürmeden tamamlanacak işi temsil eder. void, TypeScript tür bilgisidir.'],
            ['resolve()', 'Promise’i başarılı sonuçlandırır.'],
            ['reject(error)', 'Promise’i hata durumuna geçirir; await bu hatayı fırlatır.'],
            ['return', 'Hata kolundan çıkıp alttaki başarı koduna devam edilmesini engeller.'],
            ['try/catch', 'await üzerinden gelen hatayı controller’ın next(error) akışına aktarabilir.'],
        ])}
        ${takeaway('await req.session.save() yazmak yeterli değildir: bu kütüphanede save() Promise yerine Session nesnesini döndürür. Tamamlanmayı callback’ten Promise’e bağlamak gerekir.')}
    `, 'compact');

    add('05 / Session ve Promise', 'regenerate → userId → save', `
        ${code(source('backend/src/controllers/usersC.ts', 'async function establishUserSession(', 'function toAuthenticatedUserResponse('), 'GÜNCEL KOD · usersC.ts / establishUserSession')}
        ${p('<b>1.</b> Kimlik doğrulandıktan sonra regenerate ile eski oturum kimliği yenilenir. Böylece giriş öncesindeki kimliğin giriş sonrasında da aynı kalmasına dayanan session fixation riskine karşı koruma eklenir.')}
        ${p('<b>2.</b> userId, yeni session nesnesine yazılır. Önce yazıp sonra regenerate yaparsan, yeni nesneye kimliği yeniden ataman gerekir.')}
        ${p('<b>3.</b> save tamamlanana kadar başarı yanıtı verilmez. Kayıt hatasında destroy ile yeni oturum kaldırılır; hata cevabı sırasında yeniden kaydedilmesi önlenir. Asıl kayıt hatası reject edilir.')}
        ${note('Güvenlik etkisini doğru yorumla', 'Kimlik yenilenmemesi tek başına “herkes hesabı ele geçirir” demek değildir. Session fixation için saldırganın eski kimliği bilmesi veya kullanıcıya kullandırabilmesi gibi koşullar gerekir.', 'yellow')}
        ${ref([3])}
    `, 'compact');

    add('05 / Session ve Promise', 'Giriş, çıkış ve hata sırası', `
        ${steps([
            '<b>Giriş:</b> Kullanıcıyı sorgula → bcrypt ile parolayı doğrula → establishUserSession çağır → güvenli DTO’yu dön.',
            '<b>Kayıt:</b> Kullanıcıyı oluştur → yeni session kur ve kaydet → güvenli DTO’yu dön.',
            '<b>Çıkış:</b> sessionId’yi al → session’ı sil → o oturumun socket’lerini kapat → çerezi temizle → başarı dön.',
        ])}
        ${code(`const sessionId = req.sessionID;
req.session.destroy(error => {
    if (error) {
        next(error);
        return;
    }
    for (const socket of io.of("/").sockets.values()) {
        const request = socket.request as Request;
        if (request.sessionID === sessionId) {
            socket.disconnect(true);
        }
    }
    res.clearCookie("connect.sid", {
        path: "/",
        httpOnly: true,
        secure: env.NODE_ENV === "production",
        sameSite: env.NODE_ENV === "production" ? "none" : "lax",
    });
    res.sendStatus(200);
});`, 'KISALTILMIŞ GÜNCEL AKIŞ · usersC.ts / logout')}
        ${p('Başka cihazdaki ayrı session’ın socket’leri açık kalır. Aynı session’ı kullanan diğer sekmelerin bağlantıları kapanır. Kayıt sırasında kullanıcı oluşturulup session kaydı başarısız olursa, kullanıcı hesabı oluşturulmuş olabilir; session kurulması, kullanıcı oluşturma işlemini otomatik geri almaz.')}
    `, 'compact');

    add('06 / CORS, CSRF ve kaynak kontrolü', 'Origin nedir, CORS ne yapar?', `
        ${p('<b>Origin = protokol + sunucu adı + port.</b> https://market.example ile https://api.market.example farklı origin’dir. http://localhost:3000 ile http://localhost:5000 da farklıdır. URL’nin /profile yolu origin’e dahil değildir.')}
        ${table(['İki adres', 'Aynı origin mi?'], [
            ['https://market.example/a ↔ https://market.example/b', 'Evet'],
            ['http://market.example ↔ https://market.example', 'Hayır; protokol farklı'],
            ['https://market.example ↔ https://api.market.example', 'Hayır; sunucu adı farklı'],
            ['http://localhost:3000 ↔ http://localhost:5000', 'Hayır; port farklı'],
        ])}
        ${code(`app.use(cors({
    origin: [frontendOrigin],
    credentials: true,
}));`, 'GÜNCEL KOD · app.ts / CORS yanıt başlıkları')}
        ${p('CORS, tarayıcının başka origin’den gelen JavaScript’in API yanıtını okuyup okuyamayacağını belirlemesine yardım eden HTTP başlıklarıdır. Bazı isteklerde tarayıcı önce OPTIONS ile preflight kontrolü yapar. <a href="#ref-7">[7]</a>')}
        ${note('Önemli ayrım', 'CORS, kullanıcıyı doğrulamaz ve admin yetkisi vermez. Basit çapraz site istekleri sunucuya ulaşabilir; CORS yüzünden yanıtı okuyamamak, sunucudaki işlemin gerçekleşmediğini göstermez.', 'yellow')}
        ${p('<em>Cross-origin</em> ve <em>cross-site</em> aynı kavram değildir. Aynı sitenin alt alan adları farklı origin sayılabilir. SameSite çerez değerlendirmesiyle CORS origin kontrolünü birbirinin yerine koyma.')}
        ${ref([7])}
    `);

    add('06 / CORS, CSRF ve kaynak kontrolü', 'Çerez ve CSRF saldırısı', `
        ${p('<b>CSRF</b>, tarayıcının mevcut oturumunu kullanarak kullanıcının istemediği bir işlemi başka bir siteden tetikletmektir. Saldırganın çerezi JavaScript ile okuması şart değildir; tarayıcının o isteğe çerezi eklemesi yeterli olabilir. <a href="#ref-9">[9]</a>')}
        ${flow(['Kullanıcı giriş yaptı', 'Yabancı site açıldı', 'API’ye istek tetiklendi'])}
        ${p('Örnek: eski setSeenAllTrue adresi GET ile bildirimleri okunmuş yapıyordu. Kullanıcı yabancı siteyi açtığında, uygun çerez koşullarında bu adrese istek gönderilmesi bildirimlerini temizleyebilirdi.')}
        ${table(['Çerez ayarı', 'Sağladığı şey / sınırı'], [
            ['HttpOnly', 'JavaScript’in çerezi okumasını kısıtlar. Tarayıcının isteğe çerezi eklemesini tek başına engellemez.'],
            ['Secure', 'Çerezin güvenli bağlantıda gönderilmesini sağlar. CSRF kaynağını doğrulamaz.'],
            ['SameSite=Lax / Strict', 'Bazı çapraz site çerez gönderimlerini kısıtlar. GET ile veri değiştirmek Lax altında da riskli kalabilir.'],
            ['SameSite=None + Secure', 'Çapraz site gönderime izin verebilir. Tarayıcının üçüncü taraf çerez politikaları yine etkili olabilir.'],
        ])}
        ${h('Bu projede alınan iki önlem')}
        ${list([
            'Bildirim okuma, mesaj okundu bilgisi ve yazıyor bilgisi değiştiren üç GET adresi POST’a çevrildi; frontend çağrıları da güncellendi.',
            'Veri değiştiren isteklerde güvenilir Origin/Referer doğrulaması eklendi. Yalnızca POST kullanmak CSRF koruması oluşturmaz.',
        ])}
        ${ref([3, 9])}
    `);

    add('06 / CORS, CSRF ve kaynak kontrolü', 'Kaynağı sunucuda doğrula', `
        ${code(source('backend/src/middleWare/csrfProtection.ts', 'const safeMethods', undefined), 'GÜNCEL KOD · middleWare/csrfProtection.ts')}
        ${p('<b>safeMethods:</b> GET, HEAD ve OPTIONS veri değiştirmeyen uçlar için atlanır. Bu karar ancak GET adresleri gerçekten veri değiştirmiyorsa güvenlidir.')}
        ${p('<b>Öncelik:</b> Origin varsa doğrudan değerlendirilir. Hatalı veya “null” Origin, geçerli bir Referer verilerek geçilemez. Origin hiç yoksa Referer’ın yalnızca origin kısmı alınır.')}
        ${p('<b>Reddetme:</b> Kaynağı eksik, geçersiz veya izin verilen listede olmayan istek 403 alır. Bu projedeki politika, başlıksız sunucu betikleri için otomatik istisna tanımaz.')}
        ${ref([9])}
    `, 'compact');

    add('06 / CORS, CSRF ve kaynak kontrolü', 'CORS’u güvenli yapılandırmak', `
        ${code(source('backend/src/utils/trustedOrigins.ts', 'export const frontendOrigin', undefined), 'GÜNCEL KOD · utils/trustedOrigins.ts')}
        ${p('Güvenilir adresler sabit yapılandırmadan alınır. İstek sahibinin değiştirebildiği Host veya X-Forwarded-Host başlığına bakarak “güvenilir adres budur” denmez. Scheme, host ve port tam olarak eşleşir.')}
        ${code(`app.use(cors({ origin: [frontendOrigin], credentials: true }));
app.use(csrfProtection);
app.use(express.json());
app.use(Session);
app.use(rateLimitDefault);
app.use("/api/users", userRoutes);`, 'KISALTILMIŞ GÜNCEL SIRA · kayıt / log middleware’leri çıkarıldı')}
        ${table(['Kural', 'Neden?'], [
            ['Gerekli origin’leri açıkça say', 'Rastgele sitelere credential’lı yanıt okuma izni verme.'],
            ['Gelen Origin’i koşulsuz yansıtma', 'Her saldırganın adresini kabul eden liste, kaynak denetimini anlamsızlaştırır.'],
            ['Credential’lı erişimde * kullanma', 'Tarayıcı credential’lı CORS yanıtı için açık izinli origin bekler.'],
            ['Origin/Referer eksikse korumayı atlama', 'Bu projede güvenilir kaynak kanıtı olmadan değişiklik yapılmaz. Token tabanlı başka bir çözüm ayrıca tasarlanabilir.'],
            ['Yetki kontrolünü koru', 'İzin verilen siteden gelen normal kullanıcı da admin işlemi yapamaz.'],
        ])}
        ${note('Kandırma örneği', 'İzinli adres https://market.example ise https://market.example.evil.example geçerli değildir. startsWith veya gevşek includes karşılaştırmaları yerine tam origin eşleşmesi kullanılır.', 'yellow')}
        ${ref([7, 9])}
    `, 'compact');

    add('06 / CORS, CSRF ve kaynak kontrolü', 'WebSocket için ayrı kapı', `
        ${p('Socket.IO’daki CORS seçeneği HTTP long-polling için geçerlidir; WebSocket bağlantısı tarayıcının aynı CORS kısıtlamasına tabi değildir. Bizim uygulama websocket taşımasını kullanıyor. Bu yüzden bağlantı kurulurken ayrıca Origin doğrulanır. <a href="#ref-12">[12]</a>')}
        ${code(`const io = new Server(server, {
    cors: { origin: frontendOrigin, credentials: true },
    transports: ["websocket"],
    allowRequest: (request, callback) => {
        const origin = request.headers.origin;
        callback(
            null,
            typeof origin === "string" &&
                trustedOrigins.has(origin),
        );
    },
});`, 'KISALTILMIŞ GÜNCEL AKIŞ · server.ts / allowRequest')}
        ${code(source('backend/src/utils/socketSession.ts', 'export async function', undefined), 'GÜNCEL KOD · utils/socketSession.ts')}
        ${p('Kaynak kontrolünü geçen bağlantı ayrıca session ile doğrulanır. Açık socket’lerde gelen olaylardan önce oturum yeniden kontrol edilir; boşta duran bağlantılar 30 saniyelik denetimle gözden geçirilir. Dolayısıyla boşta oturum iptalinin fark edilmesinde bir kontrol aralığı kadar gecikme olabilir.')}
        ${p('Origin, tarayıcıdaki yabancı siteye karşı korumadır. Tarayıcı dışındaki istemci başlığı taklit edebilir; geçerli session ve işlem yetkisi hâlâ gereklidir. Logout ise aynı session’ın mevcut bağlantılarını doğrudan kapatır.')}
        ${ref([8, 12])}
    `, 'compact');

    add('Kendini dene', 'Kodu kapat, senaryoyu çöz', `
        ${p('Her soruyu yanıtlamadan önce hangi verinin kalıcı, hangisinin bellekte olduğunu yaz. Sonra işlemleri zaman sırasına koy. Cevaplar sonraki sayfada.')}
        ${steps([
            '<b>Stok 1.</b> İki kişi miktar 1 ile koşullu güncelleme yapıyor. İkinci isteğin null alması hangi koşulla açıklanır?',
            '<b>Stok azaldı, sipariş oluşturma hata verdi.</b> İki işlem aynı session içindeyse ve hata callback’ten dışarı çıkıyorsa ne beklenir?',
            '<b>Parola alanında select: false var.</b> Login +password ile kullanıcıyı okuyor ve res.json(user) yapıyor. Gizlilik garantisi korunmuş mudur?',
            '<b>Sipariş confirmed.</b> Aynı alıcı confirmed isteğini tekrar gönderiyor. confirmedAt ve bildirim sayısı nasıl davranmalı?',
            '<b>A ve B sekmesi açık.</b> A kapanırken callback, A’nın bağlandığı anki [A] dizisini kullanıyor. B neden yanlışlıkla kaybolabilir?',
            '<b>req.session.save() Session nesnesi döndürüyor.</b> Başına await koymak neden callback’in tamamlanmasını garanti etmez?',
            '<b>Origin: null, Referer: izinli site.</b> İstek veri değiştiriyor. Bizim middleware bu isteği kabul eder mi?',
            '<b>CORS yalnızca izinli frontend’e açık.</b> WebSocket için allowRequest kontrolünü kaldırırsan hangi koruma eksilir?',
        ])}
        ${note('Ek düşünme sorusu', 'Transaction commit oldu, sunucu bildirim göndermeden kapandı. Sipariş verisi doğru olabilir mi? Bildirim kesin ulaşmış mıdır? Veritabanı bütünlüğüyle dış etki teslimini ayrı değerlendir.', 'purple')}
    `, 'compact');

    add('Kendini dene', 'Cevaplar ve kavram haritası', `
        ${table(['Soru', 'Yanıtın özü'], [
            ['1', 'İlk işlem stoku 0 yaptıktan sonra stock ≥ 1 koşulu sağlanmaz. Eşleşme olmadığı için ikinci güncelleme stok alamaz.'],
            ['2', 'Transaction abort edilir; aynı transaction içindeki stok değişikliği ve diğer yazımlar kalıcı olmaz. Dışarıda yapılmış bir yazım otomatik geri alınmaz.'],
            ['3', 'Korunmaz. +password hash’i belgeye almıştır. DTO ile yalnızca izinli alanlar dönmelidir.'],
            ['4', 'Mevcut sipariş 200 ile dönebilir; tarih değişmemeli ve yeni bildirim oluşmamalıdır.'],
            ['5', 'Callback’in tuttuğu eski dizi B’yi içermediğinden A’yı çıkarınca [] üretir. Güncel Map değeri okunmalıdır.'],
            ['6', 'await verilen dönüş değerini bekler. Session nesnesi, callback’in tamamlanmasını temsil eden Promise değildir.'],
            ['7', 'Hayır. Origin mevcut olduğundan Referer’a düşülmez. Literal null izinli değildir; 403 alınır.'],
            ['8', 'WebSocket handshake’inin güvenilir siteden geldiğini denetleyen kapı eksilir. Session kimlik doğrulaması bu kaynağı kendiliğinden doğrulamaz.'],
        ])}
        ${flow(['Atomic: tek karar', 'Transaction: birlikte kayıt', 'Promise: tamamlanmayı bekle'])}
        ${flow(['Session: kimliği bağla', 'Yetki: işlemi sınırla', 'Origin: kaynağı denetle'])}
        ${takeaway('Bir mekanizmanın sağladığı garantiyi diğerine yükleme. Her kontrolün hangi soruya cevap verdiğini bil: kim, nereden, hangi durumda, hangi sırayla ve hangi kayıtlarla birlikte?')}
    `, 'compact');

    const sources = [
        ['MongoDB · Atomicity and Transactions', 'https://www.mongodb.com/docs/manual/core/write-operations-atomicity/'],
        ['Mongoose 8 · Transactions', 'https://mongoosejs.com/docs/8.x/docs/transactions.html'],
        ['Express · express-session', 'https://expressjs.com/en/resources/middleware/session/'],
        ['Socket.IO · express-session integration', 'https://socket.io/how-to/use-with-express-session'],
        ['MDN · Promise', 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise'],
        ['MDN · await', 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/await'],
        ['Express · CORS middleware', 'https://expressjs.com/en/resources/middleware/cors/'],
        ['OWASP · WebSocket Security', 'https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html'],
        ['OWASP · CSRF Prevention', 'https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html'],
        ['OWASP · Password Storage', 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html'],
        ['MDN · Closures', 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Closures'],
        ['Socket.IO · Handling CORS', 'https://socket.io/docs/v4/handling-cors/'],
    ];
    add('Kaynaklar ve projeye dönüş', 'Kodun yerini bul', `
        ${table(['Dosya', 'Bu belgedeki konu'], [
            ['controllers/offersC.ts', 'createSoldOffer ve setSoldOfferStage'],
            ['controllers/usersC.ts', 'DTO, establishUserSession ve logout'],
            ['server.ts', 'Socket kaynak kontrolü, presence ve yazma sırası'],
            ['utils/socketSession.ts', 'Socket oturumunu yeniden doğrulama'],
            ['middleWare/csrfProtection.ts + utils/trustedOrigins.ts', 'Kaynak kontrolü ve izinli origin’ler'],
            ['app.ts', 'CORS, session çerezi ve middleware sırası'],
        ])}
        ${p('<span class="small">Yollar backend/src/ altındadır. Bu belge uygulama kodunu açıklayan bir çalışma notudur; örneklerde gerçek parola, session anahtarı veya bağlantı sırrı bulunmaz.</span>')}
        ${h('Birincil teknik kaynaklar')}
        <div class="references">${sources.map(([title, url], i) => `<p id="ref-${i + 1}"><b>[${i + 1}]</b> <a href="${url}">${title}</a></p>`).join('')}</div>
        ${note('Doğrulama sınırı', 'Kod için backend test raporu 20, frontend 8 başarılı test bildiriyor; derlemeler tamamlandı. Testlerde MongoDB, Redis ve Elasticsearch taklit edildi; gerçek HTTP/WebSocket ve React akışları da denetlendi. Gerçek servislerle transaction/topoloji ve canlı kurulum doğrulaması ayrıca yapılmalı. Bu ders notu “bütün olası hatalar bitti” garantisi değildir.')}
        ${p('<span class="small">Kaynaklar 02 Aralık 2026 tarihinde kontrol edildi. Çevrimiçi belgeler güncellenebilir; projede kurulu sürümler kapakta belirtilmiştir.</span>')}
    `, 'compact');

    return pages;
};
