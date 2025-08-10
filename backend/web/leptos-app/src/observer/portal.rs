use leptos::*;
use leptos_router::*;
use crate::observer::api::{ObserverApiClient, InvitationValidation, ObserverPermissions};
use crate::observer::components::*;

#[component]
pub fn ObserverPortal() -> impl IntoView {
    let params = use_params_map();
    let invitation_code = move || params.get().get("invitation_code").cloned().unwrap_or_default();
    
    let (validation, set_validation) = create_signal(None::<InvitationValidation>);
    let (permissions, set_permissions) = create_signal(None::<ObserverPermissions>);
    let (loading, set_loading) = create_signal(true);
    let (error, set_error) = create_signal(None::<String>);
    let (active_tab, set_active_tab) = create_signal("contribute".to_string());
    let (success_message, set_success_message) = create_signal(None::<String>);
    
    // Validate invitation on mount
    create_effect(move |_| {
        let code = invitation_code();
        if !code.is_empty() {
            let api = ObserverApiClient::new(code.clone());
            
            spawn_local(async move {
                // Validate invitation
                match api.validate_invitation().await {
                    Ok(valid) => {
                        if valid.valid {
                            set_validation.set(Some(valid));
                            
                            // Get permissions
                            match api.get_permissions().await {
                                Ok(perms) => {
                                    set_permissions.set(Some(perms));
                                    set_loading.set(false);
                                }
                                Err(e) => {
                                    set_error.set(Some(format!("Failed to load permissions: {}", e)));
                                    set_loading.set(false);
                                }
                            }
                        } else {
                            set_error.set(Some("This invitation link is invalid or has expired".to_string()));
                            set_loading.set(false);
                        }
                    }
                    Err(e) => {
                        set_error.set(Some(format!("Failed to validate invitation: {}", e)));
                        set_loading.set(false);
                    }
                }
            });
        } else {
            set_error.set(Some("No invitation code provided".to_string()));
            set_loading.set(false);
        }
    });
    
    let on_contribution_success = Callback::new(move |response: crate::observer::api::ContributionResponse| {
        set_success_message.set(Some(format!("Contribution submitted successfully! (ID: {})", response.contribution_id)));
        // Clear message after 5 seconds
        let timeout_handle = leptos::set_timeout(
            move || set_success_message.set(None),
            std::time::Duration::from_secs(5),
        );
    });
    
    view! {
        <div class="min-h-screen bg-gradient-to-br from-blue-50 to-green-50">
            {move || if loading.get() {
                view! {
                    <div class="flex items-center justify-center min-h-screen">
                        <div class="text-center">
                            <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
                            <p class="text-gray-600">"Validating invitation..."</p>
                        </div>
                    </div>
                }
            } else if let Some(error) = error.get() {
                view! {
                    <div class="flex items-center justify-center min-h-screen">
                        <div class="bg-white rounded-lg shadow-xl p-8 max-w-md">
                            <div class="text-red-600 text-4xl mb-4 text-center">"⚠️"</div>
                            <h2 class="text-xl font-bold mb-2 text-center">"Access Denied"</h2>
                            <p class="text-gray-600 text-center">{error}</p>
                            <a
                                href="/"
                                class="mt-6 block text-center text-blue-600 hover:text-blue-700"
                            >
                                "Return to Home"
                            </a>
                        </div>
                    </div>
                }
            } else if let (Some(validation), Some(permissions)) = (validation.get(), permissions.get()) {
                let api_client = ObserverApiClient::new(invitation_code());
                
                view! {
                    <div>
                        // Header
                        <nav class="bg-white shadow-lg">
                            <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                                <div class="flex justify-between h-16">
                                    <div class="flex items-center">
                                        <h1 class="text-xl font-bold text-green-700">
                                            "🌱 Observer Portal"
                                        </h1>
                                        <span class="ml-4 text-gray-600">
                                            "for " <span class="font-semibold">{&validation.student_name}</span>
                                        </span>
                                    </div>
                                    <div class="flex items-center space-x-4">
                                        <span class="px-3 py-1 bg-blue-100 text-blue-800 rounded">
                                            {&validation.observer_role}
                                        </span>
                                        <span class="text-sm text-gray-500">
                                            "Expires: " {&validation.expires_at}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </nav>
                        
                        // Success Message
                        {move || success_message.get().map(|msg| view! {
                            <div class="max-w-7xl mx-auto px-4 mt-4">
                                <div class="bg-green-100 text-green-700 p-4 rounded-lg">
                                    {msg}
                                </div>
                            </div>
                        })}
                        
                        // Main Content
                        <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                            // Tabs
                            <div class="flex space-x-4 mb-6 border-b">
                                {if permissions.can_contribute_words || permissions.can_upload_photos {
                                    Some(view! {
                                        <button
                                            class=move || format!(
                                                "pb-2 px-1 border-b-2 font-medium {}",
                                                if active_tab.get() == "contribute" {
                                                    "border-blue-600 text-blue-600"
                                                } else {
                                                    "border-transparent text-gray-600 hover:text-gray-900"
                                                }
                                            )
                                            on:click=move |_| set_active_tab.set("contribute".to_string())
                                        >
                                            "Contribute"
                                        </button>
                                    })
                                } else {
                                    None
                                }}
                                
                                {if permissions.can_view_progress || permissions.can_view_garden {
                                    Some(view! {
                                        <button
                                            class=move || format!(
                                                "pb-2 px-1 border-b-2 font-medium {}",
                                                if active_tab.get() == "progress" {
                                                    "border-blue-600 text-blue-600"
                                                } else {
                                                    "border-transparent text-gray-600 hover:text-gray-900"
                                                }
                                            )
                                            on:click=move |_| set_active_tab.set("progress".to_string())
                                        >
                                            "Progress"
                                        </button>
                                    })
                                } else {
                                    None
                                }}
                                
                                <button
                                    class=move || format!(
                                        "pb-2 px-1 border-b-2 font-medium {}",
                                        if active_tab.get() == "history" {
                                            "border-blue-600 text-blue-600"
                                        } else {
                                            "border-transparent text-gray-600 hover:text-gray-900"
                                        }
                                    )
                                    on:click=move |_| set_active_tab.set("history".to_string())
                                >
                                    "History"
                                </button>
                            </div>
                            
                            // Tab Content
                            {move || match active_tab.get().as_str() {
                                "contribute" => view! {
                                    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                        {if permissions.can_contribute_words {
                                            Some(view! {
                                                <WordContributionForm
                                                    api_client=api_client.clone()
                                                    on_success=on_contribution_success
                                                />
                                            })
                                        } else {
                                            None
                                        }}
                                        
                                        {if permissions.can_upload_photos {
                                            Some(view! {
                                                <PhotoUploadWidget
                                                    api_client=api_client.clone()
                                                    on_success=on_contribution_success
                                                />
                                            })
                                        } else {
                                            None
                                        }}
                                    </div>
                                },
                                "progress" => view! {
                                    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                        {if permissions.can_view_progress {
                                            Some(view! {
                                                <StudentProgressCard api_client=api_client.clone()/>
                                            })
                                        } else {
                                            None
                                        }}
                                        
                                        {if permissions.can_view_garden {
                                            Some(view! {
                                                <GardenViewer api_client=api_client.clone()/>
                                            })
                                        } else {
                                            None
                                        }}
                                    </div>
                                },
                                "history" => view! {
                                    <ContributionList api_client=api_client.clone()/>
                                },
                                _ => view! { <div/> }
                            }}
                            
                            // Daily Limit Info
                            <div class="mt-8 bg-blue-50 rounded-lg p-4">
                                <p class="text-sm text-blue-800">
                                    "Daily contribution limit: "
                                    <span class="font-semibold">{permissions.daily_contribution_limit}</span>
                                    " items. Contributions are reviewed by the student before being added to their learning queue."
                                </p>
                            </div>
                        </main>
                    </div>
                }
            } else {
                view! {
                    <div class="flex items-center justify-center min-h-screen">
                        <p class="text-gray-600">"Something went wrong. Please try again."</p>
                    </div>
                }
            }}
        </div>
    }
}