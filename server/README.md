# Okey Arena Game Server

Tavla için ilk Socket.IO çevrimiçi masa prototipi.

## Çalıştırma
```sh
npm install
npm run dev
```

Varsayılan adres `http://localhost:3001`. İstemci origin değerini `CLIENT_ORIGIN` ile virgülle ayrılmış liste olarak ayarlayın.

## Olaylar
- `room:create` → oda kodu, beyaz koltuk ve yeniden bağlanma anahtarı.
- `room:join` → oda koduyla siyah koltuğa katılma.
- `room:reconnect` → oda kodu + koltuk anahtarıyla koltuğu geri alma.
- `game:roll`, `game:move`, `game:turn-end` → sunucuda doğrulanan Tavla hamleleri.
- `game:double-offer`, `game:double-response` → katlama küpü.
- `room:state`, `room:closed` → sunucu yayınları.

Her oyun komutu, gönderen soketin o odadaki koltuğu ve sıra bilgisi doğrulandıktan sonra uygulanır. İstemcinin gönderdiği oyun durumu kabul edilmez; zar sunucuda üretilir.

## Mevcut sınırlar
Bu bir geliştirme prototipidir: odalar bellekte tutulur, hesap/kimlik doğrulama ve PostgreSQL kalıcılığı henüz yoktur. Yeniden bağlanma anahtarı hassastır; üretimde HTTPS, güvenli token saklama, token yenileme, rate-limit, kalıcı oda deposu ve gözlemlenebilirlik eklenmeden internete açık dağıtım yapılmamalıdır. Şimdilik yalnızca Tavla oyun motoruna bağlıdır.
