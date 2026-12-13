use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, Emitter, Manager,
};

pub fn setup_tray(app: &App) -> tauri::Result<()> {
    let show_item = MenuItem::with_id(app, "show", "Show Sokgi", true, None::<&str>)?;
    let toggle_rec_item = MenuItem::with_id(
        app,
        "toggle-recording",
        "Start / Stop Recording",
        true,
        None::<&str>,
    )?;
    let update_item = MenuItem::with_id(
        app,
        "check-updates",
        "Check for Updates…",
        true,
        None::<&str>,
    )?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit Sokgi", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[&show_item, &toggle_rec_item, &update_item, &quit_item],
    )?;

    let builder = TrayIconBuilder::with_id("sokgi-tray")
        .tooltip("Sokgi — Local Live Transcription")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
            "toggle-recording" => {
                let _ = app.emit("tray-toggle-recording", ());
            }
            "check-updates" => {
                // Bring the window forward so the result toast is visible.
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
                let _ = app.emit("tray-check-updates", ());
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
        });

    let tray_icon = tauri::include_image!("icons/tray.png");
    let builder = builder.icon_templated(tray_icon);

    let _tray = builder.build(app)?;
    Ok(())
}
