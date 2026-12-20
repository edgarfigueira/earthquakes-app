# Atlas Sísmico Global — App Mobile (Android APK · iOS TestFlight) & PWA

Aplicação geográfica interativa de monitorização sísmica em tempo real (**USGS · IPMA · EMSC · GeoNet**) e exploração do arquivo histórico (**1900–presente**), redesenhada de raiz para interação tátil em **smartphones e tablets**, empacotada como **PWA completa**, **App Android nativa** e **App iOS nativa (Capacitor 8)**.

> **Guias simples sem jargão técnico:**
> - Android & PWA: [**README_PASSO_A_PASSO.md**](./README_PASSO_A_PASSO.md)
> - iPhone / iPad (TestFlight & App Store): [**GUIA_IOS_TESTFLIGHT.md**](./GUIA_IOS_TESTFLIGHT.md)

## Funcionalidades Principais
- **Mapa em ecrã inteiro (`100dvh`, `viewport-fit=cover`, `overscroll-behavior: none`)** com renderização Canvas para fluidez em telemóveis mesmo com milhares de eventos.
- **Toque *fat-finger friendly* (≥ 48×48 px)** com seleção por proximidade e **menu automático de desambiguação** quando vários sismos se sobrepõem (enxames sísmicos).
- **Bottom Sheet deslizável em 2 fases** no smartphone (resumo compacto mantendo ~65% do mapa visível ↔ arrasto para cima com detalhes científicos completos) e **layout Master-Detail** em tablet/desktop.
- **Lista pesquisável e ordenável** (Recentes / Magnitude / Mais próximos com GPS) + cálculo da distância do utilizador ao epicentro.
- **Corte 2D Wadati–Benioff tátil** (colocação de pontos por toque + arrasto tátil sobre o perfil sincronizado com o mapa).
- **Resiliência WebView & Offline:** pedidos externos via `CapacitorHttp` nativo (zero bloqueios CORS em Android/iOS), mapas base sem chaves de API compatíveis com WebView, bibliotecas Leaflet empacotadas localmente (zero CDN) e aviso explícito de dados guardados quando sem internet.
- **Alertas sísmicos locais (sem servidor):** verificação periódica nativa em segundo plano no **Android (`WorkManager`)** e no **iOS (`BGAppRefreshTask` + `UNUserNotificationCenter`)** com filtros de magnitude mínima (incluindo *Todos*), seleção de fornecedores (**IPMA, USGS, EMSC, GeoNet**), zona global ou raio local (GPS ou centro do mapa), resumo agrupado inteligente e abertura direta no epicentro ao tocar na notificação.
- **Integração nativa Android & iOS:** gestão progressiva do botão/gesto **Voltar** (Android), permissões nativas de GPS e notificações, `PrivacyInfo.xcprivacy` (Apple), partilha nativa, *haptics* subtis e sincronização da barra de estado Claro/Escuro.
- **8 idiomas completos:** PT, ES, EN, DE, FR, IT, NO, 中文.

## Desenvolvimento Local (Opcional)
```bash
npm install
npm run check          # Valida sintaxe JS, JSONs e paridade dos 8 idiomas
npm run prepare:web    # Copia Leaflet / Leaflet.heat / toGeoJSON para www/vendor/
npm run serve          # Abre pré-visualização PWA local
```
