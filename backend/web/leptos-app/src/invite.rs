use leptos::*;
use gloo_net::http::Request;
use serde::{Deserialize, Serialize};
use crate::state::get_session;

#[derive(Debug, Serialize, Deserialize)]
struct CreateInvitationRequest {
    role: String,
    permissions: Vec<String>,
    expires_in_hours: u32,
    max_uses: Option<u32>,
}

#[derive(Debug, Serialize, Deserialize)]
struct InvitationResponse {
    invitation_code: String,
    invitation_link: String,
    expires_at: String,
    role: String,
    permissions: Vec<String>,
}

#[component]
pub fn InviteManager() -> impl IntoView {
    let (role, set_role) = create_signal("friend".to_string());
    let (can_view_progress, set_can_view_progress) = create_signal(true);
    let (can_contribute_words, set_can_contribute_words) = create_signal(false);
    let (can_upload_photos, set_can_upload_photos) = create_signal(false);
    let (can_upload_videos, set_can_upload_videos) = create_signal(false);
    let (can_view_garden, set_can_view_garden) = create_signal(true);
    let (expires_in, set_expires_in) = create_signal(24u32);
    let (invitation_link, set_invitation_link) = create_signal(None::<String>);
    let (loading, set_loading) = create_signal(false);
    let (error, set_error) = create_signal(None::<String>);
    
    let on_create = move |_| {
        set_loading.set(true);
        set_error.set(None);
        
        let mut permissions = Vec::new();
        if can_view_progress.get() { permissions.push("view_progress".to_string()); }
        if can_contribute_words.get() { permissions.push("contribute_words".to_string()); }
        if can_upload_photos.get() { permissions.push("upload_photos".to_string()); }
        if can_upload_videos.get() { permissions.push("upload_videos".to_string()); }
        if can_view_garden.get() { permissions.push("view_garden".to_string()); }
        
        let request = CreateInvitationRequest {
            role: role.get(),
            permissions,
            expires_in_hours: expires_in.get(),
            max_uses: None,
        };
        
        spawn_local(async move {
            let session = get_session();
            if let Some(user) = session {
                match Request::post("https://api.taiwan-mandarin.com/api/invite/create")
                    .header("Authorization", &format!("Bearer {}", user.access_token))
                    .json(&request)
                    .unwrap()
                    .send()
                    .await
                {
                    Ok(response) => {
                        match response.json::<InvitationResponse>().await {
                            Ok(data) => {
                                set_invitation_link.set(Some(data.invitation_link));
                                set_loading.set(false);
                            }
                            Err(e) => {
                                set_error.set(Some(format!("Failed to parse response: {}", e)));
                                set_loading.set(false);
                            }
                        }
                    }
                    Err(e) => {
                        set_error.set(Some(format!("Failed to create invitation: {}", e)));
                        set_loading.set(false);
                    }
                }
            } else {
                set_error.set(Some("Not logged in".to_string()));
                set_loading.set(false);
            }
        });
    };
    
    let copy_to_clipboard = move |text: String| {
        if let Some(window) = web_sys::window() {
            if let Some(navigator) = window.navigator().clipboard() {
                let _ = navigator.write_text(&text);
            }
        }
    };
    
    view! {
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-xl font-semibold mb-4">"Invite Observer"</h3>
            
            {move || error.get().map(|e| view! {
                <div class="bg-red-100 text-red-700 p-3 rounded mb-4">{e}</div>
            })}
            
            {move || if let Some(link) = invitation_link.get() {
                view! {
                    <div class="bg-green-50 p-4 rounded">
                        <p class="font-semibold mb-2">"Invitation Created!"</p>
                        <div class="bg-white p-3 rounded border mb-3">
                            <p class="text-sm text-gray-600 mb-1">"Share this link:"</p>
                            <p class="font-mono text-sm break-all">{&link}</p>
                        </div>
                        <div class="flex space-x-2">
                            <button
                                class="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
                                on:click=move |_| copy_to_clipboard(link.clone())
                            >
                                "Copy Link"
                            </button>
                            <button
                                class="bg-gray-200 px-4 py-2 rounded hover:bg-gray-300"
                                on:click=move |_| set_invitation_link.set(None)
                            >
                                "Create Another"
                            </button>
                        </div>
                    </div>
                }
            } else {
                view! {
                    <div>
                        <div class="mb-4">
                            <label class="block text-sm font-medium mb-2">"Observer Role"</label>
                            <select
                                class="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                                on:change=move |ev| {
                                    let new_role = event_target_value(&ev);
                                    set_role.set(new_role.clone());
                                    
                                    // Set default permissions based on role
                                    match new_role.as_str() {
                                        "teacher" => {
                                            set_can_view_progress.set(true);
                                            set_can_contribute_words.set(true);
                                            set_can_upload_photos.set(true);
                                            set_can_upload_videos.set(true);
                                            set_can_view_garden.set(true);
                                        }
                                        "parent" => {
                                            set_can_view_progress.set(true);
                                            set_can_contribute_words.set(false);
                                            set_can_upload_photos.set(false);
                                            set_can_upload_videos.set(false);
                                            set_can_view_garden.set(true);
                                        }
                                        "tutor" => {
                                            set_can_view_progress.set(true);
                                            set_can_contribute_words.set(true);
                                            set_can_upload_photos.set(false);
                                            set_can_upload_videos.set(true);
                                            set_can_view_garden.set(true);
                                        }
                                        _ => {
                                            set_can_view_progress.set(true);
                                            set_can_contribute_words.set(false);
                                            set_can_upload_photos.set(false);
                                            set_can_upload_videos.set(false);
                                            set_can_view_garden.set(true);
                                        }
                                    }
                                }
                            >
                                <option value="friend">"Friend"</option>
                                <option value="teacher">"Teacher"</option>
                                <option value="parent">"Parent"</option>
                                <option value="tutor">"Tutor"</option>
                            </select>
                        </div>
                        
                        <div class="mb-4">
                            <label class="block text-sm font-medium mb-2">"Permissions"</label>
                            <div class="space-y-2">
                                <label class="flex items-center">
                                    <input
                                        type="checkbox"
                                        class="mr-2"
                                        prop:checked=can_view_progress
                                        on:change=move |ev| {
                                            let input = event_target::<web_sys::HtmlInputElement>(&ev);
                                            set_can_view_progress.set(input.checked());
                                        }
                                    />
                                    "View Learning Progress"
                                </label>
                                <label class="flex items-center">
                                    <input
                                        type="checkbox"
                                        class="mr-2"
                                        prop:checked=can_view_garden
                                        on:change=move |ev| {
                                            let input = event_target::<web_sys::HtmlInputElement>(&ev);
                                            set_can_view_garden.set(input.checked());
                                        }
                                    />
                                    "View Garden"
                                </label>
                                <label class="flex items-center">
                                    <input
                                        type="checkbox"
                                        class="mr-2"
                                        prop:checked=can_contribute_words
                                        on:change=move |ev| {
                                            let input = event_target::<web_sys::HtmlInputElement>(&ev);
                                            set_can_contribute_words.set(input.checked());
                                        }
                                    />
                                    "Contribute Words"
                                </label>
                                <label class="flex items-center">
                                    <input
                                        type="checkbox"
                                        class="mr-2"
                                        prop:checked=can_upload_photos
                                        on:change=move |ev| {
                                            let input = event_target::<web_sys::HtmlInputElement>(&ev);
                                            set_can_upload_photos.set(input.checked());
                                        }
                                    />
                                    "Upload Photos"
                                </label>
                                <label class="flex items-center">
                                    <input
                                        type="checkbox"
                                        class="mr-2"
                                        prop:checked=can_upload_videos
                                        on:change=move |ev| {
                                            let input = event_target::<web_sys::HtmlInputElement>(&ev);
                                            set_can_upload_videos.set(input.checked());
                                        }
                                    />
                                    "Upload Videos"
                                </label>
                            </div>
                        </div>
                        
                        <div class="mb-4">
                            <label class="block text-sm font-medium mb-2">"Expires In"</label>
                            <select
                                class="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                                on:change=move |ev| set_expires_in.set(event_target_value(&ev).parse().unwrap_or(24))
                            >
                                <option value="24">"24 hours"</option>
                                <option value="48">"48 hours"</option>
                                <option value="72">"3 days"</option>
                                <option value="168">"1 week"</option>
                            </select>
                        </div>
                        
                        <button
                            class="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:opacity-50"
                            disabled=loading
                            on:click=on_create
                        >
                            {move || if loading.get() { "Creating..." } else { "Create Invitation Link" }}
                        </button>
                    </div>
                }
            }}
        </div>
    }
}