use crate::game::{Action, Game, GameResult};
use crate::history::{Store, HISTORY_ERROR};
use axum::{
    extract::{DefaultBodyLimit, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD as B64, Engine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::{
    collections::{HashMap, VecDeque},
    net::{IpAddr, Ipv4Addr},
    sync::{atomic::{AtomicBool, Ordering}, Arc, RwLock},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tokio::sync::Mutex;
use uuid::Uuid;

mod web;
pub use web::{load_web_assets, SharedInvitation, ShortInvitation, WebAsset, WebAssets};

type ApiError = (StatusCode, Json<Value>);
fn err(s: impl ToString) -> ApiError {
    (
        StatusCode::BAD_REQUEST,
        Json(json!({"error":s.to_string()})),
    )
}
fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}
pub fn local_ip() -> String {
    if_addrs::get_if_addrs()
        .unwrap_or_default()
        .iter()
        .filter(|i| !i.is_loopback())
        .find_map(|i| match i.ip() {
            IpAddr::V4(ip) if ip.is_private() => Some(ip.to_string()),
            _ => None,
        })
        .unwrap_or_else(|| "127.0.0.1".into())
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Invitation {
    pub version: u8,
    pub endpoint: String,
    pub party_id: String,
    pub party_name: String,
    pub wifi: String,
    pub admission: String,
    pub certificate: String,
    pub expires: u64,
}
impl Invitation {
    pub fn encode(&self) -> String {
        format!(
            "imposter://join/{}",
            B64.encode(serde_json::to_vec(self).unwrap())
        )
    }
    pub fn parse(text: &str) -> GameResult<Self> {
        if text.trim().starts_with("http://") {
            return SharedInvitation::parse(text).map(|shared| shared.native);
        }
        if text.len() > 6000 {
            return Err("That invitation is too long.".into());
        }
        let data = text
            .trim()
            .strip_prefix("imposter://join/")
            .ok_or("Scan or paste an IMPOSTER invitation.")?;
        let i: Self = serde_json::from_slice(
            &B64.decode(data)
                .map_err(|_| "This invitation is damaged.")?,
        )
        .map_err(|_| "This invitation is damaged.")?;
        if i.version != 1 {
            return Err("This party needs a different app version.".into());
        }
        if i.expires < now() {
            return Err("This invitation expired. Ask the host to create a new party.".into());
        }
        let url = url::Url::parse(&i.endpoint).map_err(|_| "Invalid party address.")?;
        let ip: Ipv4Addr = url
            .host_str()
            .ok_or("Missing party address.")?
            .parse()
            .map_err(|_| "Invitations must use a local Wi-Fi address.")?;
        if url.scheme() != "https"
            || !(ip.is_private() || ip.is_loopback())
            || url.port().is_none()
            || url.path() != "/"
            || url.query().is_some()
            || !url.username().is_empty()
            || url.password().is_some()
        {
            return Err("This is not a local party invitation.".into());
        }
        if i.admission.len() != 36 || i.certificate.len() > 3000 {
            return Err("Invalid invitation credentials.".into());
        }
        Ok(i)
    }
    fn client(&self) -> GameResult<reqwest::Client> {
        let der = B64
            .decode(&self.certificate)
            .map_err(|_| "Invalid host certificate.")?;
        let cert = reqwest::Certificate::from_der(&der).map_err(|_| "Invalid host certificate.")?;
        reqwest::Client::builder()
            .https_only(true)
            .tls_built_in_root_certs(false)
            .add_root_certificate(cert)
            .no_proxy()
            .timeout(Duration::from_secs(4))
            .build()
            .map_err(|e| e.to_string())
    }
}
pub struct Host {
    pub game: Mutex<Game>,
    history: Option<Arc<std::sync::Mutex<Store>>>,
    identity: rcgen::CertifiedKey,
    network: RwLock<HostNetwork>,
    seen: Mutex<HashMap<String, Instant>>,
    diagnostics: std::sync::Mutex<VecDeque<Value>>,
    wifi_available: AtomicBool,
    web: Option<web::WebHost>,
}

struct HostNetwork {
    ip: Ipv4Addr,
    invitation: Invitation,
    browser: Option<web::BrowserInvitation>,
    shutdown: axum_server::Handle,
    web_shutdown: Arc<tokio::sync::Notify>,
}

struct Listeners {
    native: std::net::TcpListener,
    tls: axum_server::tls_rustls::RustlsConfig,
    browser: Option<tokio::net::TcpListener>,
}

impl HostNetwork {
    fn prepare(
        ip: Ipv4Addr,
        mut invitation: Invitation,
        browser_admission: Option<String>,
        identity: &rcgen::CertifiedKey,
        (native_port, browser_port): (u16, u16),
    ) -> GameResult<(Self, Listeners)> {
        let key = rcgen::KeyPair::generate().map_err(|e| e.to_string())?;
        let cert = rcgen::CertificateParams::new(vec![ip.to_string(), "localhost".into()])
            .and_then(|params| params.signed_by(&key, &identity.cert, &identity.key_pair))
            .map_err(|e| e.to_string())?;
        let key = rustls::pki_types::PrivatePkcs8KeyDer::from(key.serialize_der());
        let mut tls = rustls::ServerConfig::builder()
            .with_no_client_auth()
            .with_single_cert(vec![cert.der().clone()], key.into())
            .map_err(|e| e.to_string())?;
        tls.alpn_protocols = vec![b"h2".to_vec(), b"http/1.1".to_vec()];
        let native = std::net::TcpListener::bind((ip, native_port))
            .map_err(|e| format!("Cannot host on this network: {e}"))?;
        native.set_nonblocking(true).map_err(|e| e.to_string())?;
        let port = native.local_addr().map_err(|e| e.to_string())?.port();
        invitation.endpoint = format!("https://{ip}:{port}/");
        let (browser, browser_listener) = if let Some(admission) = browser_admission {
            let listener = std::net::TcpListener::bind((ip, browser_port))
                .map_err(|e| format!("Cannot start browser joining: {e}"))?;
            listener.set_nonblocking(true).map_err(|e| e.to_string())?;
            let port = listener.local_addr().map_err(|e| e.to_string())?.port();
            let listener =
                tokio::net::TcpListener::from_std(listener).map_err(|e| e.to_string())?;
            (
                Some(web::BrowserInvitation {
                    endpoint: format!("http://{ip}:{port}/"),
                    admission,
                }),
                Some(listener),
            )
        } else {
            (None, None)
        };
        Ok((
            Self {
                ip,
                invitation,
                browser,
                shutdown: axum_server::Handle::new(),
                web_shutdown: Arc::new(tokio::sync::Notify::new()),
            },
            Listeners {
                native,
                tls: axum_server::tls_rustls::RustlsConfig::from_config(Arc::new(tls)),
                browser: browser_listener,
            },
        ))
    }

    /// The native and browser ports (0 without browser play).
    fn ports(&self) -> (u16, u16) {
        let port = |endpoint: &str| {
            url::Url::parse(endpoint)
                .ok()
                .and_then(|url| url.port())
                .unwrap_or(0)
        };
        (
            port(&self.invitation.endpoint),
            self.browser.as_ref().map_or(0, |b| port(&b.endpoint)),
        )
    }

    fn encode(&self) -> String {
        match &self.browser {
            Some(browser) => SharedInvitation {
                version: 2,
                native: self.invitation.clone(),
                browser: browser.clone(),
            }
            .encode(),
            None => self.invitation.encode(),
        }
    }

    fn serve(&self, host: &Arc<Host>, listeners: Listeners) {
        if let Some(listener) = listeners.browser {
            web::serve(host, listener, self.web_shutdown.clone());
        }
        let router = Router::new()
            .route("/inspect", get(inspect))
            .route("/join", post(join))
            .route("/state", get(state))
            .route("/action", post(action))
            .layer(DefaultBodyLimit::max(16 * 1024))
            .with_state(Arc::downgrade(host));
        let handle = self.shutdown.clone();
        tokio::spawn(async move {
            let _ = axum_server::from_tcp_rustls(listeners.native, listeners.tls)
                .handle(handle)
                .serve(router.into_make_service())
                .await;
        });
    }
}

impl HostNetwork {
    fn close(&self) {
        self.shutdown.shutdown();
        self.web_shutdown.notify_one();
    }
}

impl Drop for HostNetwork {
    fn drop(&mut self) {
        self.close();
    }
}

/// Android closes every socket on an address when Wi-Fi drops, the party's
/// listeners included, and doesn't tell the app. If the phone gets the same
/// address back, nothing looks changed but no guest can connect. So the host
/// knocks on its own door, and reopens the same ports when nobody answers:
/// guests keep their link and reconnect by themselves.
async fn keep_listening(host: std::sync::Weak<Host>) {
    let mut every = tokio::time::interval(Duration::from_secs(2));
    every.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    loop {
        every.tick().await;
        let Some(host) = host.upgrade() else { break };
        let (ip, ports) = {
            let network = host.network.read().unwrap();
            (network.ip, network.ports())
        };
        let mut closed = false;
        for port in [ports.0, ports.1] {
            let knock = tokio::net::TcpStream::connect((ip, port));
            // A slow answer is a busy phone, not a closed door.
            closed |= port != 0
                && matches!(
                    tokio::time::timeout(Duration::from_secs(4), knock).await,
                    Ok(Err(_))
                );
        }
        if closed {
            host.reopen(ip, ports);
        }
    }
}

fn party_address(address: &str) -> GameResult<Ipv4Addr> {
    let ip: Ipv4Addr = address
        .parse()
        .map_err(|_| "Connect to Wi-Fi before hosting.")?;
    if !ip.is_private() && !ip.is_loopback() {
        return Err("Connect to a local Wi-Fi network first.".into());
    }
    Ok(ip)
}
const GAMEPLAY_VERSION: &str = "table-2.0";
const UPDATE_GUEST: &str =
    "Update Imposter to join this party, or open the invitation in your browser.";

impl Host {
    /// Listen again on the party's own address and ports. While Wi-Fi is still
    /// down the address is missing and this fails; the next knock retries.
    fn reopen(self: &Arc<Self>, ip: Ipv4Addr, ports: (u16, u16)) {
        let mut network = self.network.write().unwrap();
        if network.ip != ip || network.ports() != ports {
            return; // The address changed meanwhile and has new listeners.
        }
        let admission = network.browser.as_ref().map(|b| b.admission.clone());
        match HostNetwork::prepare(
            ip,
            network.invitation.clone(),
            admission,
            &self.identity,
            ports,
        ) {
            Ok((replacement, listeners)) => {
                replacement.serve(self, listeners);
                *network = replacement;
                drop(network);
                self.diagnostic("host_reopened", json!({}));
            }
            // Let go of a port that is half open, so the next try gets both.
            Err(_) => network.close(),
        }
    }
    fn diagnostic(&self, event: &str, data: Value) {
        let mut log = self.diagnostics.lock().unwrap();
        if log.len() == 180 {
            log.pop_front();
        }
        let at_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64;
        log.push_back(json!({"at_ms":at_ms,"event":event,"data":data}));
    }

    async fn checkin(&self, player: &str, source: &str) {
        let previous = self.seen.lock().await.insert(player.to_owned(), Instant::now());
        if let Some(previous) = previous {
            let gap = previous.elapsed();
            if gap >= Duration::from_secs(3) {
                self.diagnostic("guest_checkin_gap", json!({
                    "player_id": player, "source": source, "gap_ms": gap.as_millis() as u64
                }));
            }
        }
    }

    fn admits_native(&self, admission: &str) -> bool {
        let network = self.network.read().unwrap();
        network.invitation.admission == admission && network.invitation.expires >= now()
    }

    async fn apply(self: &Arc<Self>, actor: String, action: Action) -> GameResult<Value> {
        if self.history.is_none()
            || ![
                "begin_round",
                "deal_drawn",
                "fresh_word_deck",
                "random_rules",
                "skip_round",
            ]
            .contains(&action.kind.as_str())
        {
            let mut game = self.game.lock().await;
            game.apply(&actor, &action)?;
            return Ok(game.view(&actor));
        }
        let host = self.clone();
        // Own the transition even if the requesting client times out.
        tokio::spawn(async move {
            let mut game = host.game.lock().await;
            let mut staged = game.clone();
            staged.apply(&actor, &action)?;
            let previous = game.deck.revision;
            if staged.deck.revision != previous {
                let deck = staged.deck.clone();
                let added_deal = deck.deals.len() > game.deck.deals.len();
                let store = host.history.as_ref().expect("persistent host").clone();
                let saved = tokio::task::spawn_blocking(move || {
                    let mut store = store.lock().map_err(|_| HISTORY_ERROR)?;
                    store.save(
                        previous,
                        &deck,
                        if added_deal { deck.deals.last() } else { None },
                    )
                })
                .await
                .map_err(|_| HISTORY_ERROR.to_owned())
                .and_then(|result| result);
                if let Err(error) = saved {
                    if added_deal {
                        game.round.retry_word_id = staged.round.word_id.clone();
                        game.round.deal_error = Some(error.clone());
                        game.revision += 1;
                    }
                    return Err(error);
                }
            }
            *game = staged;
            Ok(game.view(&actor))
        })
        .await
        .map_err(|_| HISTORY_ERROR.to_owned())?
    }

    fn check_client(&self, headers: &HeaderMap) -> GameResult<()> {
        if (cfg!(not(test)) || self.history.is_some())
            && headers
                .get("x-imposter-gameplay")
                .and_then(|value| value.to_str().ok())
                != Some(GAMEPLAY_VERSION)
        {
            return Err(UPDATE_GUEST.into());
        }
        Ok(())
    }
}
// The server owns a Weak host state so closing the last local session stops it.
type HostState = std::sync::Weak<Host>;
fn upgrade(s: &HostState) -> Result<Arc<Host>, ApiError> {
    s.upgrade().ok_or_else(|| err("The host ended this party."))
}
fn bearer(headers: &HeaderMap) -> GameResult<&str> {
    headers
        .get("authorization")
        .and_then(|s| s.to_str().ok())
        .and_then(|s| s.strip_prefix("Bearer "))
        .ok_or_else(|| "Missing player credentials.".into())
}
async fn actor(host: &Host, headers: &HeaderMap, source: &str) -> GameResult<String> {
    host.check_client(headers)?;
    let token = bearer(headers)?;
    let mut g = host.game.lock().await;
    let actor = g.actor(token)?;
    g.connection(&actor, true);
    host.checkin(&actor, source).await;
    Ok(actor)
}

#[derive(Deserialize)]
struct Join {
    name: String,
    admission: String,
}
async fn inspect(
    State(state): State<HostState>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    let host = upgrade(&state)?;
    host.check_client(&headers).map_err(err)?;
    if !host.admits_native(bearer(&headers).map_err(err)?) {
        return Err(err("The invitation is no longer valid."));
    }
    let g = host.game.lock().await;
    Ok(Json(
        json!({"party_id":g.id,"name":g.name,"host_name":g.players[0].name,"wifi":g.wifi,"phase":g.phase}),
    ))
}
async fn join(
    State(state): State<HostState>,
    headers: HeaderMap,
    Json(body): Json<Join>,
) -> Result<Json<Value>, ApiError> {
    let host = upgrade(&state)?;
    host.check_client(&headers).map_err(err)?;
    if !host.admits_native(&body.admission) {
        return Err(err("The invitation is no longer valid."));
    }
    let mut game = host.game.lock().await;
    let p = game.join(&body.name).map_err(err)?;
    let v = game.view(&p.id);
    host.checkin(&p.id, "native_join").await;
    Ok(Json(json!({"token":p.token,"player_id":p.id,"view":v})))
}
async fn state(
    State(state): State<HostState>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    let host = upgrade(&state)?;
    let id = actor(&host, &headers, "native_state").await.map_err(err)?;
    let g = host.game.lock().await;
    Ok(Json(g.view(&id)))
}
async fn action(
    State(state): State<HostState>,
    headers: HeaderMap,
    Json(a): Json<Action>,
) -> Result<Json<Value>, ApiError> {
    let host = upgrade(&state)?;
    let id = actor(&host, &headers, "native_action").await.map_err(err)?;
    Ok(Json(host.apply(id, a).await.map_err(err)?))
}

pub struct Session {
    host: Option<Arc<Host>>,
    invitation: Invitation,
    client: reqwest::Client,
    token: String,
    player_id: String,
}
impl Session {
    pub async fn create(
        name: &str,
        player: &str,
        wifi: &str,
        address: Option<String>,
    ) -> GameResult<Self> {
        Self::create_inner(name, player, wifi, address, None, None).await
    }
    pub async fn create_with_web(
        name: &str,
        player: &str,
        wifi: &str,
        address: Option<String>,
        assets: Arc<WebAssets>,
    ) -> GameResult<Self> {
        Self::create_with_history(name, player, wifi, address, assets, None).await
    }
    pub async fn create_with_history(
        name: &str,
        player: &str,
        wifi: &str,
        address: Option<String>,
        assets: Arc<WebAssets>,
        history_path: Option<PathBuf>,
    ) -> GameResult<Self> {
        if !assets.contains_key("/index.html") {
            return Err(
                "The browser game bundle is missing. Rebuild the app before hosting.".into(),
            );
        }
        Self::create_inner(name, player, wifi, address, Some(assets), history_path).await
    }
    async fn create_inner(
        name: &str,
        player: &str,
        wifi: &str,
        address: Option<String>,
        assets: Option<Arc<WebAssets>>,
        history_path: Option<PathBuf>,
    ) -> GameResult<Self> {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let mut game = Game::new(name, player, wifi)?;
        let history = if let Some(path) = history_path {
            let (store, deck) = tokio::task::spawn_blocking(move || Store::open(&path))
                .await
                .map_err(|_| HISTORY_ERROR)??;
            game.deck = deck;
            Some(Arc::new(std::sync::Mutex::new(store)))
        } else {
            None
        };
        let ip = party_address(&address.unwrap_or_else(local_ip))?;
        // Keep the party's pinned trust root stable when its IP and TLS leaf change.
        let key_pair = rcgen::KeyPair::generate().map_err(|e| e.to_string())?;
        let mut params = rcgen::CertificateParams::default();
        params.is_ca = rcgen::IsCa::Ca(rcgen::BasicConstraints::Constrained(0));
        params.key_usages = vec![rcgen::KeyUsagePurpose::KeyCertSign];
        let cert = params.self_signed(&key_pair).map_err(|e| e.to_string())?;
        let identity = rcgen::CertifiedKey { cert, key_pair };
        let (network, listeners) = HostNetwork::prepare(
            ip,
            Invitation {
                version: 1,
                endpoint: String::new(),
                party_id: game.id.clone(),
                party_name: game.name.clone(),
                wifi: game.wifi.clone(),
                admission: Uuid::new_v4().to_string(),
                certificate: B64.encode(identity.cert.der()),
                expires: now() + 60 * 60 * 12,
            },
            assets.as_ref().map(|_| Uuid::new_v4().to_string()),
            &identity,
            (0, 0),
        )?;
        let invitation = network.invitation.clone();
        let token = game.players[0].token.clone();
        let player_id = game.host.clone();
        let host = Arc::new(Host {
            game: Mutex::new(game),
            history,
            identity,
            network: RwLock::new(network),
            seen: Mutex::new(HashMap::new()),
            diagnostics: std::sync::Mutex::new(VecDeque::new()),
            wifi_available: AtomicBool::new(true),
            web: assets.map(web::WebHost::new),
        });
        host.network.read().unwrap().serve(&host, listeners);
        host.diagnostic("host_started", json!({"browser_enabled":host.web.is_some()}));
        tokio::spawn(keep_listening(Arc::downgrade(&host)));
        let weak = Arc::downgrade(&host);
        tokio::spawn(async move {
            let mut stages = tokio::time::interval(Duration::from_millis(100));
            let mut interval = tokio::time::interval(Duration::from_secs(2));
            loop {
                let sweep = tokio::select! {
                    _ = stages.tick() => false,
                    _ = interval.tick() => true,
                };
                let Some(host) = weak.upgrade() else {
                    break;
                };
                // Presence and the latest heartbeat must be read under the same game lock.
                let mut game = host.game.lock().await;
                if sweep {
                    let stale: Vec<_> = host
                        .seen
                        .lock()
                        .await
                        .iter()
                        .filter_map(|(id, t)| {
                            let age = t.elapsed();
                            (age > Duration::from_secs(9)).then(|| (id.clone(), age))
                        })
                        .collect();
                    for (id, age) in stale {
                        if game.players.iter().any(|p| p.id == id && p.connected && !p.left) {
                            host.diagnostic("guest_offline", json!({
                                "player_id":id, "last_checkin_age_ms":age.as_millis() as u64,
                                "phase":game.phase, "round":game.round.id
                            }));
                            game.connection(&id, false);
                        }
                    }
                }
                if !game.streamlined() {
                    continue;
                }
                // Deal after the draw through apply, so the word is saved.
                if game.draw_done(Instant::now()) && game.round.deal_error.is_none() {
                    let action = Action {
                        id: Uuid::new_v4().to_string(),
                        round_id: game.round.id,
                        kind: "deal_drawn".into(),
                        value: Value::Null,
                    };
                    let actor = game.host.clone();
                    drop(game);
                    if let Err(error) = host.apply(actor, action.clone()).await {
                        let mut game = host.game.lock().await;
                        if game.phase == "draw" && game.round.id == action.round_id {
                            game.round.deal_error = Some(error);
                            game.phase = "topic_chosen".into();
                            game.revision += 1;
                        }
                    }
                    continue;
                }
                game.advance_reveals(Instant::now());
                if game.topic_held(Instant::now())
                    && game.round.deal_error.is_none()
                    && game.active().iter().all(|p| p.connected)
                {
                    let action = Action {
                        id: Uuid::new_v4().to_string(),
                        round_id: game.round.id,
                        kind: "begin_round".into(),
                        value: Value::Null,
                    };
                    let actor = game.host.clone();
                    drop(game);
                    if let Err(error) = host.apply(actor, action.clone()).await {
                        let mut game = host.game.lock().await;
                        if game.phase == "topic_chosen"
                            && game.round.id == action.round_id
                            && game.active().iter().all(|p| p.connected)
                            && game.round.deal_error.is_none()
                        {
                            game.round.deal_error = Some(error);
                            game.revision += 1;
                        }
                    }
                }
            }
        });
        Ok(Self {
            client: invitation.client()?,
            host: Some(host),
            invitation,
            token,
            player_id,
        })
    }
    pub async fn inspect(text: &str) -> GameResult<Value> {
        let i = Invitation::parse(text)?;
        let client = i.client()?;
        response(
            client
                .get(format!("{}inspect", i.endpoint))
                .header("X-Imposter-Gameplay", GAMEPLAY_VERSION)
                .bearer_auth(&i.admission)
                .send()
                .await,
        )
        .await
    }
    pub async fn join(text: &str, name: &str) -> GameResult<Self> {
        let invitation = Invitation::parse(text)?;
        let client = invitation.client()?;
        let v = response(
            client
                .post(format!("{}join", invitation.endpoint))
                .header("X-Imposter-Gameplay", GAMEPLAY_VERSION)
                .json(&json!({"admission":invitation.admission,"name":name}))
                .send()
                .await,
        )
        .await?;
        Ok(Self {
            host: None,
            invitation,
            client,
            token: v["token"].as_str().ok_or("Invalid host response.")?.into(),
            player_id: v["player_id"]
                .as_str()
                .ok_or("Invalid host response.")?
                .into(),
        })
    }
    pub async fn resume(text: &str, token: &str, player_id: &str) -> GameResult<Self> {
        let invitation = Invitation::parse(text)?;
        let session = Self {
            host: None,
            client: invitation.client()?,
            invitation,
            token: token.into(),
            player_id: player_id.into(),
        };
        let v = session.snapshot().await?;
        if v["my_id"] != player_id {
            return Err("That saved place belongs to another player.".into());
        }
        Ok(session)
    }
    pub fn is_host(&self) -> bool {
        self.host.is_some()
    }

    pub fn refresh_host_address(&self, address: &str) -> GameResult<()> {
        let Some(host) = &self.host else {
            return Err("Only the host can update the party address.".into());
        };
        let ip = party_address(address)?;
        let mut network = host.network.write().unwrap();
        if network.ip != ip {
            let admission = network
                .browser
                .as_ref()
                .map(|browser| browser.admission.clone());
            let (replacement, listeners) =
                HostNetwork::prepare(ip, network.invitation.clone(), admission, &host.identity, (0, 0))?;
            replacement.serve(host, listeners);
            *network = replacement;
            host.diagnostic("host_address_changed", json!({}));
        }
        Ok(())
    }

    pub fn diagnostics(&self) -> Option<Value> {
        let host = self.host.as_ref()?;
        let party_id = host.network.read().unwrap().invitation.party_id.clone();
        let events = host.diagnostics.lock().unwrap();
        Some(json!({"party_id":party_id,"events":*events}))
    }

    pub fn observe_host_wifi(&self, available: bool) {
        if let Some(host) = &self.host {
            if host.wifi_available.swap(available, Ordering::Relaxed) != available {
                host.diagnostic("host_wifi_changed", json!({"available":available}));
            }
        }
    }

    pub fn credentials(&self) -> Value {
        let (invitation, native_invitation) = if let Some(host) = &self.host {
            let network = host.network.read().unwrap();
            (network.encode(), network.invitation.encode())
        } else {
            let invitation = self.invitation.encode();
            (invitation.clone(), invitation)
        };
        json!({"invitation":invitation,"native_invitation":native_invitation,"token":self.token,"player_id":self.player_id,"is_host":self.is_host()})
    }
    pub async fn snapshot(&self) -> GameResult<Value> {
        if let Some(host) = &self.host {
            let mut view = if host.web.is_some() {
                web::host_view(host, &self.player_id).await
            } else {
                host.game.lock().await.view(&self.player_id)
            };
            view["host_invitation"] = json!(self.invitation());
            view["host_qr"] = json!(self.qr_link());
            Ok(view)
        } else {
            response(
                self.client
                    .get(format!("{}state", self.invitation.endpoint))
                    .header("X-Imposter-Gameplay", GAMEPLAY_VERSION)
                    .bearer_auth(&self.token)
                    .send()
                    .await,
            )
            .await
        }
    }
    pub async fn send(&self, action: Action) -> GameResult<Value> {
        if let Some(host) = &self.host {
            if host.web.is_some()
                && ["approve_reconnect", "reject_reconnect"].contains(&action.kind.as_str())
            {
                web::decide_recovery(host, &action).await?;
                return self.snapshot().await;
            }
            host.apply(self.player_id.clone(), action).await?;
            self.snapshot().await
        } else {
            response(
                self.client
                    .post(format!("{}action", self.invitation.endpoint))
                    .header("X-Imposter-Gameplay", GAMEPLAY_VERSION)
                    .bearer_auth(&self.token)
                    .json(&action)
                    .send()
                    .await,
            )
            .await
        }
    }
    /// Turns a scanned QR into the full invitation; other text is unchanged.
    pub async fn resolve(text: &str) -> GameResult<String> {
        match ShortInvitation::parse(text) {
            Some(short) => short.resolve().await,
            None => Ok(text.trim().into()),
        }
    }
    /// The text for the host's QR: the short link when browsers can join.
    fn qr_link(&self) -> String {
        self.host
            .as_ref()
            .and_then(|host| {
                let network = host.network.read().unwrap();
                ShortInvitation::link(&network.invitation, network.browser.as_ref()?)
            })
            .unwrap_or_else(|| self.invitation())
    }
    pub fn invitation(&self) -> String {
        if let Some(host) = &self.host {
            return host.network.read().unwrap().encode();
        }
        self.invitation.encode()
    }
}
async fn response(r: Result<reqwest::Response, reqwest::Error>) -> GameResult<Value> {
    let r =
        r.map_err(|_| "Can't reach the host. Check the shared Wi-Fi and try again.".to_string())?;
    let status = r.status();
    let value: Value = r
        .json()
        .await
        .map_err(|_| "The host sent an invalid response.")?;
    if !status.is_success() {
        return Err(value["error"]
            .as_str()
            .unwrap_or("The host rejected this action.")
            .into());
    }
    Ok(value)
}

#[derive(Default)]
pub struct Sessions {
    pub entries: Mutex<HashMap<String, Arc<Session>>>,
    pub web_assets: Arc<WebAssets>,
    pub history_path: Option<PathBuf>,
}
impl Sessions {
    pub fn with_web_assets(assets: WebAssets) -> Self {
        Self {
            entries: Mutex::new(HashMap::new()),
            web_assets: Arc::new(assets),
            history_path: None,
        }
    }
    pub async fn insert(&self, s: Session) -> String {
        let id = Uuid::new_v4().to_string();
        self.entries.lock().await.insert(id.clone(), Arc::new(s));
        id
    }
    pub async fn get(&self, id: &str) -> GameResult<Arc<Session>> {
        self.entries
            .lock()
            .await
            .get(id)
            .cloned()
            .ok_or_else(|| "This session ended. Return home and join again.".into())
    }
    pub async fn remove(&self, id: &str) {
        self.entries.lock().await.remove(id);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    // Browser guests send the version from src/api.ts; it must match the host's
    // or every browser guest is told to reload.
    #[test]
    fn browser_client_sends_the_host_gameplay_version() {
        let api = include_str!("../../../src/api.ts");
        assert!(
            api.contains(&format!("\"X-Imposter-Gameplay\": \"{GAMEPLAY_VERSION}\"")),
            "src/api.ts must send X-Imposter-Gameplay: {GAMEPLAY_VERSION}"
        );
    }
    // The host advances timed stages on its own schedule, so tests poll for them.
    pub(crate) async fn wait_phase(session: &Session, phase: &str) -> Value {
        for _ in 0..120 {
            let view = session.snapshot().await.unwrap();
            if view["phase"] == phase {
                return view;
            }
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
        panic!("the party never reached {phase}");
    }
    #[tokio::test]
    async fn a_deal_after_the_power_card_draw_is_saved_to_the_word_deck() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("deck.sqlite3");
        let host = Session::create_inner("Cards", "Alex", "Wi-Fi", Some("127.0.0.1".into()), None, Some(path))
            .await
            .unwrap();
        let invitation = host.invitation();
        let mut guests = Vec::new();
        for name in ["Sam", "Mia", "Ben", "Ivy", "Leo"] {
            guests.push(Session::join(&invitation, name).await.unwrap());
        }
        let command = |round_id, kind: &str, value| Action {
            id: Uuid::new_v4().to_string(),
            round_id,
            kind: kind.into(),
            value,
        };
        host.send(command(0, "power_cards", json!(true))).await.unwrap();
        for guest in &guests {
            guest.send(command(0, "ready", json!(true))).await.unwrap();
        }
        host.send(command(0, "start", Value::Null)).await.unwrap();
        for session in std::iter::once(&host).chain(&guests) {
            session.send(command(1, "topic_vote", json!(["animals"]))).await.unwrap();
        }
        // Everyone can pay for a draw, so the round opens on the draw.
        host.send(command(1, "dev_cards", json!({"points": 3}))).await.unwrap();
        wait_phase(&host, "draw").await;
        for session in std::iter::once(&host).chain(&guests) {
            session.send(command(1, "skip_draw", Value::Null)).await.unwrap();
        }
        wait_phase(&host, "roles").await;
        let inner = host.host.as_ref().unwrap();
        let deck = inner.game.lock().await.deck.clone();
        assert_eq!(deck.deals.len(), 1);
        let store = inner.history.as_ref().unwrap();
        assert_eq!(store.lock().unwrap().saved(), (deck.revision, 1));
    }
    #[tokio::test]
    async fn durable_deal_failure_keeps_cards_concealed_and_retry_consumes_once() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("deck.sqlite3");
        let host = Session::create_inner(
            "Deck test",
            "Alex",
            "Wi-Fi",
            Some("127.0.0.1".into()),
            None,
            Some(path),
        )
        .await
        .unwrap();
        let invitation = host.invitation();
        let invited = Invitation::parse(&invitation).unwrap();
        let outdated = invited
            .client()
            .unwrap()
            .get(format!("{}inspect", invited.endpoint))
            .bearer_auth(&invited.admission)
            .send()
            .await
            .unwrap();
        assert_eq!(outdated.status(), StatusCode::BAD_REQUEST);
        // A 1.3.x client can neither join nor act in a 2.0 game.
        let client = invited.client().unwrap();
        for (route, body) in [
            ("join", json!({"admission":invited.admission,"name":"Old"})),
            ("action", json!({"id":"1","round_id":0,"kind":"ready","value":true})),
        ] {
            let refused = client
                .post(format!("{}{route}", invited.endpoint))
                .header("X-Imposter-Gameplay", "power-cards-ready-vote")
                .bearer_auth(&host.token)
                .json(&body)
                .send()
                .await
                .unwrap();
            assert_eq!(refused.status(), StatusCode::BAD_REQUEST);
            assert_eq!(refused.json::<Value>().await.unwrap()["error"], UPDATE_GUEST);
        }
        let sam = Session::join(&invitation, "Sam").await.unwrap();
        let mia = Session::join(&invitation, "Mia").await.unwrap();
        let command = |round_id, kind: &str, value| Action {
            id: Uuid::new_v4().to_string(),
            round_id,
            kind: kind.into(),
            value,
        };
        for guest in [&sam, &mia] {
            guest.send(command(0, "ready", json!(true))).await.unwrap();
        }
        host.send(command(0, "start", Value::Null)).await.unwrap();
        for session in [&host, &sam, &mia] {
            session
                .send(command(1, "topic_vote", json!(["animals"])))
                .await
                .unwrap();
        }
        let inner = host.host.as_ref().unwrap();
        let store = inner.history.as_ref().unwrap();
        store.lock().unwrap().reject_deals(true);
        // The host scheduler also tries this deal; both must fail the same way.
        let action = command(1, "begin_round", Value::Null);
        assert_eq!(host.send(action.clone()).await.unwrap_err(), HISTORY_ERROR);
        assert_eq!(sam.snapshot().await.unwrap()["private_role"], Value::Null);
        let prepared_word = {
            let game = inner.game.lock().await;
            assert!(game.deck.deals.is_empty());
            assert_eq!(game.phase, "topic_chosen");
            game.round.retry_word_id.clone().unwrap()
        };
        store.lock().unwrap().reject_deals(false);
        let first = host.send(action.clone()).await.unwrap();
        assert_eq!(first["phase"], "roles");
        assert_eq!(
            first["private_role"],
            host.send(action).await.unwrap()["private_role"]
        );
        let game = inner.game.lock().await;
        assert_eq!(game.deck.deals.len(), 1);
        assert_eq!(game.deck.deals[0].word, prepared_word);
    }
    #[tokio::test]
    async fn real_tls_clients_join_reconnect_and_reject_wrong_credentials() {
        let host = Session::create(
            "Network test",
            "Alex",
            "Test Wi-Fi",
            Some("127.0.0.1".into()),
        )
        .await
        .unwrap();
        let text = host.invitation();
        let details = Session::inspect(&text).await.unwrap();
        assert_eq!(details["name"], "Network test");
        let a = Session::join(&text, "Sam").await.unwrap();
        let b = Session::join(&text, "Mia").await.unwrap();
        assert_eq!(
            host.snapshot().await.unwrap()["players"]
                .as_array()
                .unwrap()
                .len(),
            3
        );
        for s in [&a, &b] {
            s.send(Action {
                id: Uuid::new_v4().to_string(),
                round_id: 0,
                kind: "ready".into(),
                value: json!(true),
            })
            .await
            .unwrap();
        }
        host.send(Action {
            id: Uuid::new_v4().to_string(),
            round_id: 0,
            kind: "start".into(),
            value: Value::Null,
        })
        .await
        .unwrap();
        for session in [&host, &a, &b] {
            session
                .send(Action {
                    id: Uuid::new_v4().to_string(),
                    round_id: 1,
                    kind: "topic_vote".into(),
                    value: json!(["food"]),
                })
                .await
                .unwrap();
        }
        // The host deals automatically once the topic is locked.
        let view = wait_phase(&a, "roles").await;
        assert!(view["result"].is_null());
        let c = a.credentials();
        let resumed = Session::resume(
            &text,
            c["token"].as_str().unwrap(),
            c["player_id"].as_str().unwrap(),
        )
        .await
        .unwrap();
        assert_eq!(resumed.snapshot().await.unwrap()["my_id"], view["my_id"]);
        assert!(Session::resume(&text, "bad", &a.player_id).await.is_err());
        let mut invite = Invitation::parse(&text).unwrap();
        invite.admission = Uuid::new_v4().to_string();
        assert!(Session::join(&invite.encode(), "Other").await.is_err());
        let other = Session::create("Other", "Host", "Test Wi-Fi", Some("127.0.0.1".into()))
            .await
            .unwrap();
        let cert = Invitation::parse(&other.invitation()).unwrap();
        invite.certificate = cert.certificate;
        assert!(Session::inspect(&invite.encode()).await.is_err());
    }
    #[test]
    fn rejects_remote_and_expired_invitations() {
        let i = Invitation {
            version: 1,
            endpoint: "https://8.8.8.8:443/".into(),
            party_id: "p".into(),
            party_name: "p".into(),
            wifi: "w".into(),
            admission: Uuid::new_v4().to_string(),
            certificate: "x".into(),
            expires: now() + 10,
        };
        assert!(Invitation::parse(&i.encode()).is_err());
        let mut i = i;
        i.endpoint = "https://127.0.0.1:443/".into();
        i.expires = 0;
        assert!(Invitation::parse(&i.encode()).is_err());
    }
}
