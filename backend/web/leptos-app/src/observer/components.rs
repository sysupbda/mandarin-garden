use leptos::*;
use web_sys::{File, HtmlInputElement};
use crate::observer::api::{ObserverApiClient, WordContribution, ContributionResponse, Contribution, StudentGardenView, StudentProgress};

#[component]
pub fn WordContributionForm(
    api_client: ObserverApiClient,
    on_success: Callback<ContributionResponse>,
) -> impl IntoView {
    let (traditional, set_traditional) = create_signal(String::new());
    let (simplified, set_simplified) = create_signal(String::new());
    let (english, set_english) = create_signal(String::new());
    let (category, set_category) = create_signal("general".to_string());
    let (notes, set_notes) = create_signal(String::new());
    let (loading, set_loading) = create_signal(false);
    let (error, set_error) = create_signal(None::<String>);
    
    let on_submit = move |ev: web_sys::SubmitEvent| {
        ev.prevent_default();
        
        if traditional.get().is_empty() || english.get().is_empty() {
            set_error.set(Some("Please fill in required fields".to_string()));
            return;
        }
        
        set_loading.set(true);
        set_error.set(None);
        
        let api = api_client.clone();
        let on_success = on_success.clone();
        
        spawn_local(async move {
            let word = WordContribution {
                traditional: traditional.get(),
                simplified: if simplified.get().is_empty() {
                    traditional.get()
                } else {
                    simplified.get()
                },
                english: english.get().split(',').map(|s| s.trim().to_string()).collect(),
                category: category.get(),
                notes: if notes.get().is_empty() { None } else { Some(notes.get()) },
            };
            
            match api.contribute_word(word).await {
                Ok(response) => {
                    on_success.call(response);
                    // Clear form
                    set_traditional.set(String::new());
                    set_simplified.set(String::new());
                    set_english.set(String::new());
                    set_notes.set(String::new());
                    set_loading.set(false);
                }
                Err(e) => {
                    set_error.set(Some(e));
                    set_loading.set(false);
                }
            }
        });
    };
    
    view! {
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">"Contribute a Word"</h3>
            
            <form on:submit=on_submit>
                {move || error.get().map(|e| view! {
                    <div class="bg-red-100 text-red-700 p-3 rounded mb-4">{e}</div>
                })}
                
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label class="block text-sm font-medium mb-1">"Traditional Chinese *"</label>
                        <input
                            type="text"
                            class="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                            prop:value=traditional
                            on:input=move |ev| set_traditional.set(event_target_value(&ev))
                            placeholder="e.g., 你好"
                            required
                        />
                    </div>
                    
                    <div>
                        <label class="block text-sm font-medium mb-1">"Simplified (optional)"</label>
                        <input
                            type="text"
                            class="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                            prop:value=simplified
                            on:input=move |ev| set_simplified.set(event_target_value(&ev))
                            placeholder="Leave empty if same"
                        />
                    </div>
                </div>
                
                <div class="mt-4">
                    <label class="block text-sm font-medium mb-1">"English Translations *"</label>
                    <input
                        type="text"
                        class="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                        prop:value=english
                        on:input=move |ev| set_english.set(event_target_value(&ev))
                        placeholder="hello, hi (comma-separated)"
                        required
                    />
                </div>
                
                <div class="mt-4">
                    <label class="block text-sm font-medium mb-1">"Category"</label>
                    <select
                        class="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                        on:change=move |ev| set_category.set(event_target_value(&ev))
                    >
                        <option value="general">"General"</option>
                        <option value="food">"Food & Drink"</option>
                        <option value="transport">"Transportation"</option>
                        <option value="shopping">"Shopping"</option>
                        <option value="daily">"Daily Life"</option>
                        <option value="business">"Business"</option>
                    </select>
                </div>
                
                <div class="mt-4">
                    <label class="block text-sm font-medium mb-1">"Notes (optional)"</label>
                    <textarea
                        class="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                        rows="2"
                        prop:value=notes
                        on:input=move |ev| set_notes.set(event_target_value(&ev))
                        placeholder="Context or usage notes"
                    />
                </div>
                
                <button
                    type="submit"
                    class="mt-4 w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:opacity-50"
                    disabled=loading
                >
                    {move || if loading.get() { "Submitting..." } else { "Submit Word" }}
                </button>
            </form>
        </div>
    }
}

#[component]
pub fn PhotoUploadWidget(
    api_client: ObserverApiClient,
    on_success: Callback<ContributionResponse>,
) -> impl IntoView {
    let (dragging, set_dragging) = create_signal(false);
    let (file, set_file) = create_signal(None::<File>);
    let (context, set_context) = create_signal(String::new());
    let (preview_url, set_preview_url) = create_signal(None::<String>);
    let (loading, set_loading) = create_signal(false);
    let (error, set_error) = create_signal(None::<String>);
    
    let file_input_ref = create_node_ref::<HtmlInputElement>();
    
    let handle_file = move |file: File| {
        set_file.set(Some(file.clone()));
        
        // Create preview URL
        let url = web_sys::Url::create_object_url_with_blob(&file).ok();
        set_preview_url.set(url);
    };
    
    let on_file_select = move |ev: web_sys::Event| {
        let input = ev.target().unwrap().dyn_into::<HtmlInputElement>().unwrap();
        if let Some(files) = input.files() {
            if let Some(file) = files.item(0) {
                handle_file(file);
            }
        }
    };
    
    let on_drop = move |ev: web_sys::DragEvent| {
        ev.prevent_default();
        set_dragging.set(false);
        
        if let Some(data_transfer) = ev.data_transfer() {
            if let Some(files) = data_transfer.files() {
                if let Some(file) = files.item(0) {
                    handle_file(file);
                }
            }
        }
    };
    
    let on_submit = move |_| {
        if let Some(file) = file.get() {
            set_loading.set(true);
            set_error.set(None);
            
            let api = api_client.clone();
            let on_success = on_success.clone();
            let context_value = context.get();
            
            spawn_local(async move {
                match api.upload_photo(file, context_value).await {
                    Ok(response) => {
                        on_success.call(response);
                        set_file.set(None);
                        set_preview_url.set(None);
                        set_context.set(String::new());
                        set_loading.set(false);
                    }
                    Err(e) => {
                        set_error.set(Some(e));
                        set_loading.set(false);
                    }
                }
            });
        }
    };
    
    view! {
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">"Upload Photo"</h3>
            
            {move || error.get().map(|e| view! {
                <div class="bg-red-100 text-red-700 p-3 rounded mb-4">{e}</div>
            })}
            
            <div
                class=move || format!(
                    "border-2 border-dashed rounded-lg p-8 text-center transition-colors {}",
                    if dragging.get() { "border-blue-500 bg-blue-50" } else { "border-gray-300" }
                )
                on:dragover=move |ev| { ev.prevent_default(); set_dragging.set(true); }
                on:dragleave=move |_| set_dragging.set(false)
                on:drop=on_drop
            >
                {move || if let Some(url) = preview_url.get() {
                    view! {
                        <div>
                            <img src=url class="max-h-64 mx-auto mb-4 rounded"/>
                            <button
                                class="text-red-600 hover:text-red-700"
                                on:click=move |_| {
                                    set_file.set(None);
                                    set_preview_url.set(None);
                                }
                            >
                                "Remove"
                            </button>
                        </div>
                    }
                } else {
                    view! {
                        <div>
                            <div class="text-4xl mb-2">"📷"</div>
                            <p class="text-gray-600 mb-4">"Drag and drop a photo here, or click to select"</p>
                            <input
                                type="file"
                                accept="image/*"
                                class="hidden"
                                node_ref=file_input_ref
                                on:change=on_file_select
                            />
                            <button
                                type="button"
                                class="bg-gray-200 px-4 py-2 rounded hover:bg-gray-300"
                                on:click=move |_| {
                                    if let Some(input) = file_input_ref.get() {
                                        input.click();
                                    }
                                }
                            >
                                "Choose File"
                            </button>
                        </div>
                    }
                }}
            </div>
            
            {move || file.get().map(|_| view! {
                <div class="mt-4">
                    <label class="block text-sm font-medium mb-1">"Context (What is this photo of?)"</label>
                    <input
                        type="text"
                        class="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                        prop:value=context
                        on:input=move |ev| set_context.set(event_target_value(&ev))
                        placeholder="e.g., Restaurant menu, street sign, etc."
                    />
                    
                    <button
                        class="mt-4 w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:opacity-50"
                        disabled=loading
                        on:click=on_submit
                    >
                        {move || if loading.get() { "Uploading..." } else { "Upload Photo" }}
                    </button>
                </div>
            })}
        </div>
    }
}

#[component]
pub fn ContributionList(
    api_client: ObserverApiClient,
) -> impl IntoView {
    let (contributions, set_contributions) = create_signal(Vec::<Contribution>::new());
    let (loading, set_loading) = create_signal(true);
    
    // Load contributions on mount
    create_effect(move |_| {
        let api = api_client.clone();
        spawn_local(async move {
            match api.get_contributions().await {
                Ok(data) => {
                    set_contributions.set(data);
                    set_loading.set(false);
                }
                Err(_) => {
                    set_loading.set(false);
                }
            }
        });
    });
    
    view! {
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">"Your Contributions"</h3>
            
            {move || if loading.get() {
                view! { <p class="text-gray-500">"Loading contributions..."</p> }
            } else if contributions.get().is_empty() {
                view! { <p class="text-gray-500">"No contributions yet"</p> }
            } else {
                view! {
                    <div class="space-y-3">
                        <For
                            each=move || contributions.get()
                            key=|c| c.id.clone()
                            children=move |contribution| {
                                view! {
                                    <div class="border rounded p-3">
                                        <div class="flex justify-between items-start">
                                            <div>
                                                <span class="font-medium">{&contribution.contribution_type}</span>
                                                <span class=move || format!(
                                                    "ml-2 px-2 py-1 text-xs rounded {}",
                                                    match contribution.status.as_str() {
                                                        "pending" => "bg-yellow-100 text-yellow-800",
                                                        "approved" => "bg-green-100 text-green-800",
                                                        "rejected" => "bg-red-100 text-red-800",
                                                        _ => "bg-gray-100 text-gray-800",
                                                    }
                                                )>
                                                    {&contribution.status}
                                                </span>
                                            </div>
                                            <span class="text-sm text-gray-500">{&contribution.submitted_at}</span>
                                        </div>
                                    </div>
                                }
                            }
                        />
                    </div>
                }
            }}
        </div>
    }
}

#[component]
pub fn GardenViewer(
    api_client: ObserverApiClient,
) -> impl IntoView {
    let (garden, set_garden) = create_signal(None::<StudentGardenView>);
    let (loading, set_loading) = create_signal(true);
    
    // Load garden state on mount
    create_effect(move |_| {
        let api = api_client.clone();
        spawn_local(async move {
            match api.get_student_garden().await {
                Ok(data) => {
                    set_garden.set(Some(data));
                    set_loading.set(false);
                }
                Err(_) => {
                    set_loading.set(false);
                }
            }
        });
    });
    
    view! {
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">"Student's Garden"</h3>
            
            {move || if loading.get() {
                view! { <p class="text-gray-500">"Loading garden..."</p> }
            } else if let Some(garden) = garden.get() {
                view! {
                    <div>
                        <div class="bg-gradient-to-b from-blue-50 to-green-50 rounded-lg p-8 mb-4">
                            <div class="text-center">
                                <div class="text-6xl mb-4">"🌳"</div>
                                <p class="text-2xl font-bold">{format!("{:.1}m tall", garden.tree_height)}</p>
                                <p class="text-gray-600">{format!("{} branches", garden.tree_branches)}</p>
                            </div>
                        </div>
                        
                        <div class="grid grid-cols-2 gap-4">
                            <div class="text-center p-4 bg-gray-50 rounded">
                                <div class="text-2xl mb-1">"🌸"</div>
                                <p class="text-lg font-semibold">{garden.total_flowers}</p>
                                <p class="text-sm text-gray-600">"Flowers"</p>
                            </div>
                            <div class="text-center p-4 bg-gray-50 rounded">
                                <div class="text-2xl mb-1">"🍃"</div>
                                <p class="text-lg font-semibold">{format!("{:.0}%", garden.leaf_density * 100.0)}</p>
                                <p class="text-sm text-gray-600">"Leaf Density"</p>
                            </div>
                        </div>
                        
                        <div class="mt-4 text-sm text-gray-600">
                            <p>"Last watered: "{&garden.last_watered}</p>
                            <p>"Growth rate: "{format!("{:.1}x", garden.growth_rate)}</p>
                        </div>
                    </div>
                }
            } else {
                view! { <p class="text-gray-500">"Unable to load garden"</p> }
            }}
        </div>
    }
}

#[component]
pub fn StudentProgressCard(
    api_client: ObserverApiClient,
) -> impl IntoView {
    let (progress, set_progress) = create_signal(None::<StudentProgress>);
    let (loading, set_loading) = create_signal(true);
    
    // Load progress on mount
    create_effect(move |_| {
        let api = api_client.clone();
        spawn_local(async move {
            match api.get_student_progress().await {
                Ok(data) => {
                    set_progress.set(Some(data));
                    set_loading.set(false);
                }
                Err(_) => {
                    set_loading.set(false);
                }
            }
        });
    });
    
    view! {
        <div class="bg-white rounded-lg shadow p-6">
            <h3 class="text-lg font-semibold mb-4">"Learning Progress"</h3>
            
            {move || if loading.get() {
                view! { <p class="text-gray-500">"Loading progress..."</p> }
            } else if let Some(progress) = progress.get() {
                view! {
                    <div class="space-y-4">
                        <div class="flex justify-between items-center">
                            <span class="text-gray-600">"Words Learned"</span>
                            <span class="text-xl font-bold">{progress.words_learned}</span>
                        </div>
                        
                        <div class="flex justify-between items-center">
                            <span class="text-gray-600">"Current Streak"</span>
                            <span class="text-xl font-bold">
                                {progress.current_streak} " days 🔥"
                            </span>
                        </div>
                        
                        <div class="flex justify-between items-center">
                            <span class="text-gray-600">"Average Accuracy"</span>
                            <span class="text-xl font-bold">
                                {format!("{:.0}%", progress.average_accuracy)}
                            </span>
                        </div>
                        
                        <div class="flex justify-between items-center">
                            <span class="text-gray-600">"Practice Time"</span>
                            <span class="text-xl font-bold">
                                {format!("{} min", progress.total_practice_time / 60)}
                            </span>
                        </div>
                        
                        {progress.last_session.map(|session| view! {
                            <div class="pt-2 border-t text-sm text-gray-500">
                                "Last session: " {session}
                            </div>
                        })}
                        
                        {if progress.weekly_goals_met {
                            view! {
                                <div class="bg-green-50 text-green-700 p-2 rounded text-center">
                                    "✅ Weekly goals achieved!"
                                </div>
                            }
                        } else {
                            view! {
                                <div class="bg-yellow-50 text-yellow-700 p-2 rounded text-center">
                                    "Keep going to meet weekly goals!"
                                </div>
                            }
                        }}
                    </div>
                }
            } else {
                view! { <p class="text-gray-500">"Unable to load progress"</p> }
            }}
        </div>
    }
}