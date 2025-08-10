pub mod app;
pub mod components;
pub mod audio;
pub mod api;
pub mod state;
pub mod trial;
pub mod observer;
pub mod invite;

use leptos::*;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn run_app() {
    console_error_panic_hook::set_once();
    console_log::init_with_level(log::Level::Debug).expect("error initializing logger");
    
    log::info!("Taiwan Mandarin Learning - Web App Starting");
    
    mount_to_body(|| {
        view! {
            <app::App/>
        }
    });
}