//! 棂 / Lattice —— Windows 桌面小组件平台
//!
//! 分三层：
//!   - 前端（src/）：平台外壳 + 组件运行时（沙箱 iframe + RPC 桥）
//!   - 本模块：把前端需要的能力收敛成少量命令
//!   - desktop / runner：窗口层级、裁剪、焦点，以及"把画布上的组件变成真窗口"
//!
//! 主窗口承担"设计态"：摆组件、调层级、授权限。
//! 点"投放到桌面"之后，每个 Placement 变成一个独立的 WebviewWindow，
//! 主窗口最小化退场，组件就留在桌面上。

pub mod agent;
pub mod agent_policy;
pub mod assistant_session;
pub mod assistant_session_policy;
pub mod assistant_window;
pub mod audio;
pub mod audio_policy;
pub mod autostart;
pub mod autostart_policy;
pub mod backup;
// 能力体检：判据（纯逻辑，`rustc --test` 能单跑）和探针（碰 Win32 / COM / 文件）。
// 只在启动和设置页显式刷新时跑，**没有定时器** —— 理由写在 `capability_probe.rs` 头部
pub mod capability_policy;
pub mod capability_probe;
pub mod catalogue_policy;
pub mod crash;
pub mod crash_policy;
pub mod csp;
pub mod desktop;
pub mod diagnostics;
pub mod dictation;
pub mod dictation_button;
pub mod dictation_policy;
// 听写的第二个后端（经典 SAPI 5）。和 WinRT 读的不是同一份语言库，
// 所以两套都要在 —— 理由写在文件头
pub mod dictation_sapi;
pub mod egress;
pub mod export;
pub mod export_policy;
pub mod fs_policy;
pub mod gpu;
pub mod gpu_policy;
pub mod guide_policy;
pub mod guides;
pub mod guides_overlay;
pub mod hands;
pub mod hands_policy;
pub mod instance;
pub mod input_policy;
pub mod llm;
pub mod llm_policy;
pub mod mcp;
pub mod mcp_policy;
pub mod media;
pub mod metrics;
pub mod metrics_policy;
pub mod network;
pub mod package;
pub mod package_policy;
pub mod network_policy;
pub mod occlusion;
pub mod occlusion_policy;
pub mod open;
pub mod open_policy;
pub mod pet;
pub mod pet_policy;
pub mod power;
pub mod power_policy;
pub mod presence;
pub mod presence_policy;
pub mod protocol;
pub mod runner;
pub mod screen_policy;
pub mod secrets;
pub mod secrets_policy;
pub mod signature;
pub mod signature_policy;
pub mod shell_policy;
pub mod skills;
pub mod skills_policy;
pub mod state;
pub mod store;
pub mod term;
pub mod term_policy;
pub mod tray;
pub mod usage;
pub mod usage_policy;
pub mod visibility;
pub mod wallpaper;
pub mod watch;
pub mod watch_policy;
pub mod web_policy;
pub mod widget_store;
pub mod widgets;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // 单实例：已经有 Lattice 在跑就把主窗口翻出来，然后本进程退出。
    // 必须在建窗口之前判 —— 晚一步，两套组件窗口就已经各自建出来了。
    if !instance::claim() {
        instance::signal_existing();
        return;
    }

    // 这台机器上 WebView2 的 GPU 进程起不来：窗口建出来了、URL 也对，
    // 但渲染进程不工作，画面一片白，脚本也不执行（eval 返回 Ok 却什么都没跑）。
    // 把 GPU 挪进浏览器进程（--in-process-gpu）就好了。
    //
    // 注意**不要**顺手加 --disable-gpu-compositing：它会把 DirectComposition
    // 关掉，WebView2 的透明背景直接退回白底；加上它之后透明窗口甚至建不出来
    // （HRESULT 0x8007139F）。想恢复默认行为：启动前设 LATTICE_GPU=1。
    let software_render = std::env::var("LATTICE_GPU").map(|v| v != "1").unwrap_or(true);
    if software_render && std::env::var_os("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").is_none() {
        // SAFETY: 在任何线程创建之前设置，单线程阶段写入环境变量是安全的
        unsafe {
            std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", "--in-process-gpu");
        }
    }

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        // 自动更新：只在用户点了"Check for updates"时跑，不后台轮询。
        // 后台轮询一个只发布几次的项目，等于每台机器每天替你发一次请求
        .plugin(tauri_plugin_updater::Builder::new().build())
        // 组件的 `file.save`：保存对话框（`export.rs`）。插件只是"弹框"这一件事，
        // 写什么、写到哪儿仍然由我们那条命令说了算
        .plugin(tauri_plugin_dialog::init())
        // 听写的全局热键（0027 §3 决定②）。插件只管"按下了"这件事，
        // 开不开麦、打不打字仍然是 dictation.rs 那一份状态说了算
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    // 只认按下：松开那一次再触发就等于"开了又关"
                    if event.state() == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                        dictation::toggle_system(app);
                    }
                })
                .build(),
        )
        .manage(runner::Runner::default())
        .manage(pet::RuntimeState::default())
        // agent 端点：默认关，开关在设置菜单里。它要转发请求给主窗口，
        // 所以状态得先 manage 好（见 agent.rs 的模块注释）
        .manage(agent::Agent::default())
        .setup(|app| {
            // 第二次启动 → 唤回主窗口的那条线程
            instance::listen(app.handle().clone());
            // 明文 key 搬进密封库（0026 §4）。放在最前面：后面任何一处读
            // `assistant.json` 都该看到"key 在密封库里"这个事实，而不是先读到
            // 明文、再由某次保存顺带搬走。失败不拦启动 —— 最坏情况是"还没加密"
            llm::migrate_keys(app.handle());
            guard_main_close(app.handle());
            // 主窗口最小化时 `document.visibilityState` 不会变，画布上的组件
            // 会继续按心跳空转 —— 可见性得从这里发下去（见 visibility.rs）
            if let Some(main) = app.get_webview_window("main") {
                visibility::watch(&main);
                // 使用热力图：一分钟里只要有一个 Lattice 窗口在前台，就 +1。
                // 组件窗口在 runner.rs 的 create() 里各自 watch（见 usage.rs 模块注释）
                usage::watch(&main);
            }
            usage::start(app.handle());
            // 托盘失败不该拖垮启动：最坏情况是回到"没有托盘"的旧行为
            if let Err(error) = tray::setup(app.handle()) {
                eprintln!("[lattice] could not create the tray icon: {error}");
            }
            // 组件目录的文件监听：改完文件存盘，卡片自己刷新
            watch::start(app.handle().clone());
            // 被别的窗口挡住不产生任何事件，只能自己轮询（见 occlusion.rs）
            occlusion::watch_all(app.handle());
            // 自启那条注册表命令可能指着上一次的安装位置（升级、换盘、
            // 或者开发态写进去的 target\debug 路径）。启动时对一次账
            autostart::reconcile();
            // agent 端点：磁盘上说开着才开。关着的时候**不 bind**，
            // 不是"绑上但拒绝"（见 agent.rs）
            agent::start(app.handle().clone());
            // 听写：磁盘上说开着才建浮钮、才注册热键（默认关，和 agent 端点同一条规矩）。
            // 关着的时候**不碰麦克风**、不建窗口、不占热键
            dictation::boot(app.handle());
            // 能力体检：启动探一次，结果存着。设置页要刷新时自己再问一次
            // （`capability_probe(true)`）。放后台线程 —— 它要枚举音频设备，
            // 十几毫秒，够让主窗口晚一帧出来
            capability_probe::boot(app.handle().clone());
            // 桌宠默认关闭；只有用户在管理页明确显示时才建独立窗口。
            Ok(())
        })
        // 用户组件不在前端资源里，得靠自定义协议把 %APPDATA% 下的文件发给 iframe
        .register_uri_scheme_protocol(protocol::SCHEME, protocol::handle)
        .register_uri_scheme_protocol(protocol::PET_SCHEME, protocol::handle_pet)
        .invoke_handler(tauri::generate_handler![
            widgets::list_widgets,
            widgets::widgets_dir,
            widgets::install_widget,
            widgets::uninstall_widget,
            widgets::widget_backup_info,
            widgets::widget_rollback,
            desktop::apply_window_layer,
            runner::widget_layer_probe,
            state::state_read,
            state::state_write,
            state::state_clear,
            widget_store::widget_store_read,
            widget_store::widget_store_write,
            widget_store::widget_store_update,
            widget_store::widget_store_clear,
            runner::sync_widget_windows,
            runner::close_widget_windows,
            runner::widget_host_config,
            runner::widget_report_rect,
            runner::widget_set_pinned,
            runner::widget_set_layer,
            runner::widget_set_region,
            runner::widget_close,
            runner::widget_reload,
            runner::widget_set_theme,
            runner::widget_set_language,
            runner::widget_set_appearance,
            guides::guide_targets,
            guides::guide_show,
            open::open_external,
            export::file_save,
            wallpaper::widget_wallpaper,
            metrics::system_metrics,
            power::system_power,
            media::media_session,
            media::media_control,
            audio::audio_level,
            runner::set_widgets_paused,
            runner::widgets_paused,
            autostart::autostart_get,
            autostart::autostart_set,
            network::network_fetch,
            store::store_load_catalogue,
            store::store_download,
            store::store_install,
            store::store_report,
            llm::llm_profiles,
            llm::llm_profile_save,
            llm::llm_profile_remove,
            llm::llm_profile_activate,
            llm::llm_set_key,
            llm::llm_models,
            llm::assistant_config_path,
            llm::assistant_config_open,
            llm::assistant_config_import,
            llm::llm_chat,
            llm::llm_chat_stream,
            llm::llm_chat_cancel,
            llm::assistant_hands,
            llm::assistant_hands_save,
            llm::assistant_mode,
            llm::assistant_mode_set,
            skills::assistant_skills,
            skills::assistant_skills_save,
            skills::assistant_skill_import,
            skills::assistant_skill_remove,
            assistant_session::assistant_sessions,
            assistant_session::assistant_session_load,
            assistant_session::assistant_session_save,
            assistant_session::assistant_session_rename,
            assistant_session::assistant_session_delete,
            hands::assistant_tool,
            mcp::mcp_servers,
            mcp::mcp_servers_save,
            mcp::mcp_tools,
            hands::hands_cancel,
            agent::agent_status,
            agent::agent_activity,
            agent::agent_set_enabled,
            agent::agent_reply,
            agent::assistant_snapshot,
            agent::assistant_act,
            agent::assistant_ask,
            agent::assistant_widget_tools,
            agent::assistant_widget_call,
            assistant_window::assistant_window_toggle,
            assistant_window::assistant_window_hide,
            assistant_window::assistant_window_save_pos,
            assistant_window::assistant_window_state,
            assistant_window::assistant_window_mode,
            assistant_window::assistant_window_appearance,
            assistant_window::assistant_window_locked,
            assistant_window::assistant_window_sidebar,
            assistant_window::assistant_window_font_scale,
            assistant_window::assistant_window_save_rect,
            presence::presence_report,
            presence::presence_get,
            pet::pet_skins,
            pet::pet_state,
            pet::pet_status,
            pet::pet_runtime_report,
            pet::pet_choose,
            pet::pet_set_hidden,
            pet::pet_save_rect,
            pet::pet_boot,
            pet::pet_act,
            pet::pet_set_region,
            usage::usage_read,
            usage::usage_clear,
            term::term_write,
            term::term_stop,
            term::term_state,
            term::term_dispose,
            secrets::secret_set,
            secrets::secret_get,
            secrets::secret_delete,
            secrets::secrets_status,
            dictation::dictation_status,
            dictation::dictation_recheck,
            dictation::dictation_start,
            dictation::dictation_stop,
            dictation::dictation_cancel,
            dictation::dictation_level,
            dictation::dictation_settings,
            dictation::dictation_settings_set,
            dictation::dictation_open_settings,
            // 能力体检。`refresh` 为真才重探，否则给启动时那一份
            capability_probe::capability_probe,
            quit_app,
            show_main_window,
            restart_app,
        ])
        .build(tauri::generate_context!())
        .expect("failed to start Lattice");

    // 使用记录的最后一道保险：不管从哪条路退出（设置里的 Quit、托盘 Quit、
    // 更新后的 restart、以后新加的入口），进程真正结束前都把内存里那几分钟补上。
    // 只在 quit_app 里 flush 是不够的 —— 托盘那条直接 `app.exit(0)`，走不到它。
    app.run(|_app, event| {
        if let tauri::RunEvent::Exit = event {
            usage::flush();
            // 终端组件的常驻 shell：一个都不许留。实例销毁那条路在宿主页卸载时
            // 已经走过一次，但"组件早删了、进程还在"永远会遇到，退出是最后一道
            term::kill_all();
        }
    });
}

/// 桌面上还有组件窗口时，"关掉主窗口"只该是收起来，不是退出
///
/// 没有这一层的话行为是断的：主窗口被销毁，组件窗口还在（所以进程不退），
/// 但没有任何入口能把主窗口要回来 —— 既没有托盘，也没有菜单。
/// 用户只能去任务管理器结束进程。真正退出走设置菜单里的 Quit（`quit_app`）。
fn guard_main_close(app: &tauri::AppHandle) {
    let Some(main) = app.get_webview_window("main") else {
        return;
    };

    let handle = app.clone();
    let window = main.clone();
    main.on_window_event(move |event| {
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
            if has_background_windows(&handle) {
                api.prevent_close();
                let _ = window.hide();
                // hide() 不动尺寸、不触发 Resized：画布上的组件得靠这一句才知道
                // 自己已经不在屏幕上了（否则定时器照跑）
                visibility::sync(&window);
                // assistant 小窗跟着收起来。它不销毁（对话还在里面），只是藏起来
                assistant_window::hide(&handle);
            }
        }
    });
}

fn has_background_windows(app: &tauri::AppHandle) -> bool {
    let has_widgets = app
        .webview_windows()
        .keys()
        .any(|label| label.starts_with(runner::LABEL_PREFIX));
    let has_visible_pet = app
        .get_webview_window(pet::LABEL)
        .is_some_and(|window| window.is_visible().unwrap_or(false));
    has_widgets || has_visible_pet
}

/// 真的退出：连同桌面上的组件一起收掉
#[tauri::command]
fn quit_app(app: tauri::AppHandle) {
    // 使用记录每 5 分钟才落一次盘，退出前把这几分钟补上（Exit 那层还会兜一次）
    usage::flush();
    app.exit(0);
}

/// 把主窗口翻出来（供设置菜单 / 将来的托盘用）
#[tauri::command]
fn show_main_window(app: tauri::AppHandle) {
    instance::show_main(&app);
}

/// 更新装完之后重启自己。
///
/// 必须 `restart()` 而不是 `exit(0)`：装好的新二进制只有新进程才会跑，
/// 而"更新完应用自己消失了"在用户眼里就是更新失败。`restart` 会重新拉起
/// 一个进程，桌面上的组件窗口跟着重建（`restoreOnLaunch` 那条链路）。
#[tauri::command]
fn restart_app(app: tauri::AppHandle) {
    // 重启是"旧进程结束、新进程接过内存里的东西"，那几分钟得先落地
    usage::flush();
    app.restart();
}
