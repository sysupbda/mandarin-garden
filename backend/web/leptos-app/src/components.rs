use leptos::*;
use leptos_router::*;
use crate::api::ApiClient;
use crate::state::{save_session, User};

#[component]
pub fn Navigation() -> impl IntoView {
    let navigate = use_navigate();
    
    view! {
        <nav class="bg-white shadow-lg">
            <div class="max-w-7xl mx-auto px-4">
                <div class="flex justify-between h-16">
                    <div class="flex items-center space-x-8">
                        <h1 class="text-xl font-bold text-green-700">"🌱 Taiwan Garden"</h1>
                        <a href="/dashboard" class="text-gray-700 hover:text-green-600">"Dashboard"</a>
                        <a href="/practice" class="text-gray-700 hover:text-green-600">"Practice"</a>
                        <a href="/garden" class="text-gray-700 hover:text-green-600">"Garden"</a>
                    </div>
                    <div class="flex items-center">
                        <button
                            class="text-gray-700 hover:text-red-600"
                            on:click=move |_| {
                                crate::state::clear_session();
                                navigate("/", Default::default());
                            }
                        >
                            "Logout"
                        </button>
                    </div>
                </div>
            </div>
        </nav>
    }
}

#[component]
pub fn RegisterForm() -> impl IntoView {
    let (email, set_email) = create_signal(String::new());
    let (password, set_password) = create_signal(String::new());
    let (confirm_password, set_confirm_password) = create_signal(String::new());
    let (selected_languages, set_selected_languages) = create_signal(Vec::<String>::new());
    let (error, set_error) = create_signal(None::<String>);
    let (loading, set_loading) = create_signal(false);
    let navigate = use_navigate();
    
    let on_submit = move |ev: web_sys::SubmitEvent| {
        ev.prevent_default();
        
        if password.get() != confirm_password.get() {
            set_error.set(Some("Passwords do not match".to_string()));
            return;
        }
        
        if selected_languages.get().is_empty() {
            set_error.set(Some("Please select at least one source language".to_string()));
            return;
        }
        
        set_loading.set(true);
        set_error.set(None);
        
        spawn_local(async move {
            let client = ApiClient::new();
            match client.register(email.get(), password.get(), selected_languages.get()).await {
                Ok(response) => {
                    let user = User {
                        id: response.user_id,
                        email: response.email,
                        subscription_tier: response.subscription_tier,
                        access_token: response.access_token,
                        refresh_token: response.refresh_token,
                    };
                    save_session(&user);
                    navigate("/dashboard", Default::default());
                }
                Err(e) => {
                    set_error.set(Some(e));
                    set_loading.set(false);
                }
            }
        });
    };
    
    view! {
        <form on:submit=on_submit>
            {move || error.get().map(|e| view! {
                <div class="bg-red-100 text-red-700 p-3 rounded mb-4">{e}</div>
            })}
            
            <div class="mb-4">
                <label class="block text-sm font-medium mb-2">"Email"</label>
                <input
                    type="email"
                    class="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-green-500"
                    prop:value=email
                    on:input=move |ev| set_email.set(event_target_value(&ev))
                    required
                />
            </div>
            
            <div class="mb-4">
                <label class="block text-sm font-medium mb-2">"Password"</label>
                <input
                    type="password"
                    class="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-green-500"
                    prop:value=password
                    on:input=move |ev| set_password.set(event_target_value(&ev))
                    required
                />
            </div>
            
            <div class="mb-4">
                <label class="block text-sm font-medium mb-2">"Confirm Password"</label>
                <input
                    type="password"
                    class="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-green-500"
                    prop:value=confirm_password
                    on:input=move |ev| set_confirm_password.set(event_target_value(&ev))
                    required
                />
            </div>
            
            <div class="mb-6">
                <label class="block text-sm font-medium mb-2">"Source Languages"</label>
                <div class="space-y-2">
                    <LanguageCheckbox language="English" code="en" selected_languages=set_selected_languages/>
                    <LanguageCheckbox language="Français" code="fr" selected_languages=set_selected_languages/>
                    <LanguageCheckbox language="Deutsch" code="de" selected_languages=set_selected_languages/>
                    <LanguageCheckbox language="فارسی" code="fa" selected_languages=set_selected_languages/>
                </div>
            </div>
            
            <button
                type="submit"
                class="w-full bg-green-600 text-white py-2 rounded hover:bg-green-700 disabled:opacity-50"
                disabled=loading
            >
                {move || if loading.get() { "Creating Account..." } else { "Register" }}
            </button>
        </form>
    }
}

#[component]
fn LanguageCheckbox(
    language: &'static str,
    code: &'static str,
    selected_languages: WriteSignal<Vec<String>>,
) -> impl IntoView {
    let on_change = move |ev: web_sys::Event| {
        let input = ev.target().unwrap().dyn_into::<web_sys::HtmlInputElement>().unwrap();
        selected_languages.update(|langs| {
            if input.checked() {
                langs.push(code.to_string());
            } else {
                langs.retain(|l| l != code);
            }
        });
    };
    
    view! {
        <label class="flex items-center">
            <input
                type="checkbox"
                value=code
                class="mr-2"
                on:change=on_change
            />
            {language}
        </label>
    }
}

#[component]
pub fn LoginForm() -> impl IntoView {
    let (email, set_email) = create_signal(String::new());
    let (password, set_password) = create_signal(String::new());
    let (error, set_error) = create_signal(None::<String>);
    let (loading, set_loading) = create_signal(false);
    let navigate = use_navigate();
    
    let on_submit = move |ev: web_sys::SubmitEvent| {
        ev.prevent_default();
        set_loading.set(true);
        set_error.set(None);
        
        spawn_local(async move {
            let client = ApiClient::new();
            match client.login(email.get(), password.get()).await {
                Ok(response) => {
                    let user = User {
                        id: response.user_id,
                        email: response.email,
                        subscription_tier: response.subscription_tier,
                        access_token: response.access_token,
                        refresh_token: response.refresh_token,
                    };
                    save_session(&user);
                    navigate("/dashboard", Default::default());
                }
                Err(e) => {
                    set_error.set(Some(e));
                    set_loading.set(false);
                }
            }
        });
    };
    
    view! {
        <form on:submit=on_submit>
            {move || error.get().map(|e| view! {
                <div class="bg-red-100 text-red-700 p-3 rounded mb-4">{e}</div>
            })}
            
            <div class="mb-4">
                <label class="block text-sm font-medium mb-2">"Email"</label>
                <input
                    type="email"
                    class="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-green-500"
                    prop:value=email
                    on:input=move |ev| set_email.set(event_target_value(&ev))
                    required
                />
            </div>
            
            <div class="mb-6">
                <label class="block text-sm font-medium mb-2">"Password"</label>
                <input
                    type="password"
                    class="w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-green-500"
                    prop:value=password
                    on:input=move |ev| set_password.set(event_target_value(&ev))
                    required
                />
            </div>
            
            <button
                type="submit"
                class="w-full bg-green-600 text-white py-2 rounded hover:bg-green-700 disabled:opacity-50"
                disabled=loading
            >
                {move || if loading.get() { "Logging in..." } else { "Login" }}
            </button>
        </form>
    }
}

#[component]
pub fn DashboardStats() -> impl IntoView {
    view! {
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
            <StatCard title="Words Learned" value="127" icon="📚"/>
            <StatCard title="Current Streak" value="7 days" icon="🔥"/>
            <StatCard title="Accuracy" value="85%" icon="🎯"/>
        </div>
    }
}

#[component]
fn StatCard(title: &'static str, value: &'static str, icon: &'static str) -> impl IntoView {
    view! {
        <div class="bg-white rounded-lg shadow p-6">
            <div class="flex items-center justify-between">
                <div>
                    <p class="text-gray-500 text-sm">{title}</p>
                    <p class="text-2xl font-bold">{value}</p>
                </div>
                <div class="text-3xl">{icon}</div>
            </div>
        </div>
    }
}

#[component]
pub fn PracticeSession() -> impl IntoView {
    view! {
        <div class="bg-white rounded-lg shadow p-8">
            <p class="text-gray-600">"Practice session component - Coming soon!"</p>
        </div>
    }
}

#[component]
pub fn Garden3D() -> impl IntoView {
    view! {
        <div class="bg-white rounded-lg shadow p-8">
            <p class="text-gray-600">"3D Garden visualization - Coming soon!"</p>
            <canvas id="garden-canvas" class="w-full h-96 bg-gray-100 rounded mt-4"/>
        </div>
    }
}