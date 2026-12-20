# Guia Passo a Passo — Publicar o Atlas Sísmico Global na Google Play Store

Este guia explica, em linguagem simples e sem precisar do Android Studio, tudo o que precisas de fazer para publicar a app **Atlas Sísmico Global** (`io.github.edgarfigueira.earthquakes`) na **Google Play Store**.

O projeto já está preparado tecnicamente com:
- Compilação automática do pacote **`.aab` (Android App Bundle)** exigido pela Play Store no GitHub Actions.
- **Android 16 (API 36)** configurado (requisito obrigatório da Google Play desde agosto de 2026).
- **Política de Privacidade pública** bilingue (PT/EN) pronta em:
  `https://edgarfigueira.github.io/earthquakes-app/privacy.html`
- **Imagens oficiais da loja** já prontas na pasta `store-assets/google-play/`:
  - Ícone `512×512`: `store-assets/google-play/icon-512x512.png`
  - Banner principal (PT) `1024×500`: `store-assets/google-play/feature-graphic-pt-1024x500.png`
  - Banner principal (EN) `1024×500`: `store-assets/google-play/feature-graphic-en-1024x500.png`

---

## Passo 1 — Criar a Conta na Google Play Console (15 min)

1. Acede a [play.google.com/console/signup](https://play.google.com/console/signup) com a tua conta Google.
2. Escolhe **Conta Pessoal** *(para ti próprio; não requer empresa nem número D-U-N-S)*.
3. Paga a taxa de registo única de **US$ 25** (cartão de débito/crédito; **não** há anuidade e serve para quantas apps quiseres).
4. Conclui a verificação de identidade (Cartão de Cidadão ou Passaporte) e a verificação de telemóvel através da app **Google Play Console** no teu Android.
5. Aguarda o email de confirmação da Google (normalmente 1 a 3 dias úteis).

---

## Passo 2 — Criar a Chave Digital (Keystore) e Guardar no GitHub (5 min)

A Google Play exige que o ficheiro `.aab` venha assinado com uma chave privada tua. **Nunca** coloques este ficheiro no código — vamos guardá-lo de forma encriptada nos **GitHub Secrets**.

### 2.1. Gerar a chave no teu computador (só se faz uma vez na vida)
Abre o Terminal (macOS/Linux) ou PowerShell (Windows) com Java instalado e corre:

```bash
keytool -genkeypair -v -keystore atlas-sismico-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias atlas-sismico
```

O comando vai pedir-te:
- Uma **palavra-passe** (escolhe uma forte e guarda-a num gestor de passwords!).
- O teu nome, cidade e país (`PT`).

> **MUITO IMPORTANTE:** Guarda uma cópia de segurança do ficheiro `atlas-sismico-upload.jks` e da palavra-passe (ex.: Google Drive privado ou pen encriptada).

### 2.2. Converter a chave para texto (Base64)
- **macOS / Linux:**
  ```bash
  base64 -w 0 atlas-sismico-upload.jks > keystore.b64.txt
  ```
  *(No macOS usa `base64 -i atlas-sismico-upload.jks -o keystore.b64.txt`)*
- **Windows (PowerShell):**
  ```powershell
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("atlas-sismico-upload.jks")) | Set-Content keystore.b64.txt
  ```

### 2.3. Colar os 4 Secrets no GitHub
1. Vai ao repositório no GitHub: **Settings → Secrets and variables → Actions → New repository secret**.
2. Cria exatamente estes **4 secrets**:
   - `ANDROID_KEYSTORE_BASE64` → cola todo o conteúdo de `keystore.b64.txt`
   - `ANDROID_KEYSTORE_PASSWORD` → a palavra-passe que definiste
   - `ANDROID_KEY_ALIAS` → `atlas-sismico`
   - `ANDROID_KEY_PASSWORD` → a mesma palavra-passe

Depois de colares no GitHub, podes apagar `keystore.b64.txt` do teu PC (mantendo apenas o backup seguro de `atlas-sismico-upload.jks`).

---

## Passo 3 — Descarregar o Ficheiro `.aab` Assinado

1. No GitHub, abre o separador **Actions → Build Android APK & PWA Bundle → Run workflow**.
2. Aguarda ~2 minutos até ficar verde.
3. No fim da execução (ou na página **Releases → latest**), descarrega:
   - **`atlas-sismico-playstore.aab`** → é este o ficheiro que vais enviar para a Google Play Console!
   - *(Bonus: também passa a gerar automaticamente `atlas-sismico-release.apk` assinado para download direto no teu site.)*

---

## Passo 4 — Criar a App e Preencher a Ficha da Loja

Na **Google Play Console**, clica em **Criar aplicação**:
- **Nome da app:** `Atlas Sísmico Global`
- **Idioma predefinido:** `Português (Portugal)`
- **App ou jogo:** `App`
- **Gratuita ou paga:** `Gratuita`

### Textos prontos a copiar (Português — Portugal)

- **Nome da app (máx. 30 caracteres):**
  ```text
  Atlas Sísmico Global
  ```
- **Descrição curta (máx. 80 caracteres):**
  ```text
  Sismos em tempo real (USGS, IPMA, EMSC, GeoNet), placas, falhas e alertas.
  ```
- **Descrição completa:**
  ```text
  O Atlas Sísmico Global é uma ferramenta interativa de monitorização sísmica e neotectónica concebida para telemóvel e tablet, reunindo dados oficiais de quatro grandes agências sismológicas num único mapa fluido.

  FUNCIONALIDADES PRINCIPAIS:
  • Catálogos agregados em tempo real: USGS (global), IPMA (Portugal Continental, Açores e Madeira), EMSC-CSEM (Europa e Mediterrâneo) e GeoNet (Nova Zelândia), com deduplicação espácio-temporal automática.
  • Alertas sísmicos inteligentes: filtra por magnitude mínima, agência ou raio local (GPS), com notificações agrupadas em segundo plano e histórico persistente (7 dias) para localizar imediatamente o epicentro.
  • Cartografia geológica e neotectónica: fronteiras de placas tectónicas e falhas ativas (GEM / UCERF3), mapas base claro, escuro, topográfico e satélite.
  • Análise científica transparente: cortes em profundidade 2D (Wadati–Benioff), energia sísmica radiada (Gutenberg–Richter), potencial sismogénico (Wells & Coppersmith), radares de enxames sísmicos e exploração de arquivo histórico USGS.
  • Experiência nativa para toque: lista pesquisável e ordenável (recentes, magnitude ou proximidade), seleção assistida de epicentros próximos, tema claro/escuro e 8 idiomas.

  NOTA DE TRANSPARÊNCIA:
  Esta é uma aplicação científica independente desenvolvida por Edgar Figueira que consulta diretamente feeds públicos oficiais (USGS, IPMA, EMSC-CSEM e GeoNet). Não representa oficialmente nenhuma agência governamental.
  ```

### Textos prontos a copiar (English — opcional para tradução na loja)

- **App name:** `Global Seismic Atlas`
- **Short description:** `Real-time earthquakes (USGS, IPMA, EMSC, GeoNet), faults, plates & alerts.`
- **Full description:**
  ```text
  Global Seismic Atlas is a touch-native earthquake and neotectonics monitoring app combining live public feeds from four major seismological agencies in one fast interactive map.

  KEY FEATURES:
  • Multi-agency live monitoring: USGS (global), IPMA (Portugal, Azores & Madeira), EMSC-CSEM (Europe & Mediterranean), and GeoNet (New Zealand), with automatic spatio-temporal deduplication.
  • Smart seismic alerts: filter by minimum magnitude, agency, or local GPS radius, with grouped background notifications and a 7-day persistent alert history to trace straight back to any epicenter.
  • Neotectonic cartography: tectonic plate boundaries and active fault datasets (GEM / UCERF3) over light, dark, topographic, and satellite basemaps.
  • Scientific tools: 2D Wadati–Benioff depth cross-sections, Gutenberg–Richter radiated seismic energy, Wells & Coppersmith seismogenic potential, swarm radar, and USGS historical archive explorer.
  • Mobile-first design: searchable & sortable earthquake list, clustered epicenter picker, light/dark themes, and 8 languages.

  DISCLAIMER:
  Independent scientific application created by Edgar Figueira using open public seismic feeds (USGS, IPMA, EMSC-CSEM, GeoNet). Not affiliated with any government agency.
  ```

### Imagens obrigatórias da Ficha da Loja
- **Ícone da app (`512×512`):** carrega `store-assets/google-play/icon-512x512.png`
- **Gráfico de destaques / Feature Graphic (`1024×500`):** carrega `store-assets/google-play/feature-graphic-pt-1024x500.png` (e `feature-graphic-en-1024x500.png` na tradução inglesa)
- **Capturas de ecrã (mínimo 2 de telemóvel):** tira 4–6 *screenshots* diretamente no teu Android (mapa global, detalhes de um sismo, lista de sismos, corte em profundidade 2D, modal de alertas e modo escuro).

---

## Passo 5 — Respostas Exatas aos Formulários da Play Console

Na secção **Conteúdo da aplicação (App Content)**, preenche exatamente assim:

| Secção | O que responder |
| --- | --- |
| **Política de Privacidade** | `https://edgarfigueira.github.io/earthquakes-app/privacy.html` |
| **Acesso à app** | Todas as funcionalidades estão disponíveis sem acesso especial (sem login). |
| **Anúncios** | **Não**, a minha app não contém anúncios. |
| **Classificação etária (IARC)** | Categoria *Referência, notícias ou educacional* → responder **Não** a violência/conteúdo sensível → resulta em **PEGI 3 / Livre**. |
| **Público-alvo** | Seleciona **13+ / Maiores de 18** (ou público geral, indicando que não se destina especificamente a crianças — evita revisões extra desnecessárias). |
| **Apps de notícias** | **Não** |
| **Apps governamentais** | **Não** (a app é independente e apenas lê dados científicos abertos). |
| **Segurança de dados (Data Safety)** | **A tua app recolhe ou partilha dados de utilizador obrigatórios?** → **Não** *(o GPS opcional é processado apenas no dispositivo para calcular distâncias e nunca é enviado para servidores do programador)*. |
| **Categoria da loja** | **Educação** ou **Mapas e navegação** |
| **Email de contacto** | O teu email público de contacto profissional. |

---

## Passo 6 — Teste Fechado (12 Testadores × 14 Dias) e Publicação Pública

Para contas pessoais criadas após novembro de 2023, a Google Play exige um teste fechado antes de abrir ao público:

1. No menu esquerdo, vai a **Testar → Teste fechado → Criar faixa** (ou usa a faixa *Alpha* existente).
2. Carrega o ficheiro **`atlas-sismico-playstore.aab`** e envia a versão para revisão da Google (costuma aprovar em 1–3 dias).
3. Na aba **Testadores**, cria uma lista de emails (contas Google/Gmail) — **convida 16 a 20 pessoas** (amigos, colegas de investigação, LinkedIn) para teres margem acima do mínimo de **12**.
4. Assim que o teste fechado for aprovado, envia o **link de adesão Web** aos testadores e pede-lhes que:
   - Cliquem em **«Tornar-me testador»**;
   - Instalam a app pela Play Store;
   - **Abram a app pelo menos 2–3 vezes durante 14 dias** e **não a desinstalem** durante esse período.
5. Passados **14 dias contínuos** com ≥ 12 testadores inscritos, aparece o botão **«Pedir acesso à Produção»** no painel principal.
6. Responde ao pequeno questionário sobre o teste (o que foi testado e melhorias aplicadas) e aguarda a aprovação final (normalmente menos de 7 dias).
7. Aprovado! Vai a **Produção → Promover versão** do Teste Fechado para Produção e a tua app fica disponível mundialmente na **Google Play Store**!
