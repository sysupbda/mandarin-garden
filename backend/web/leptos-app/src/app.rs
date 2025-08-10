use leptos::*;
use leptos_router::*;
use leptos_meta::*;
use crate::components::*;
use crate::trial::TrialMode;
use crate::state::AppState;
use crate::observer::ObserverPortal;
use crate::invite::InviteManager;

#[component]
pub fn App() -> impl IntoView {
    provide_meta_context();
    let app_state = create_rw_signal(AppState::new());
    provide_context(app_state);
    
    view! {
        <Stylesheet id="leptos" href="/pkg/style.css"/>
        <Meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <Title text="Taiwan Mandarin Learning"/>
        
        <Router>
            <Routes>
                <Route path="/" view=HomePage/>
                <Route path="/trial" view=TrialMode/>
                <Route path="/register" view=RegisterPage/>
                <Route path="/login" view=LoginPage/>
                <Route path="/dashboard" view=DashboardPage/>
                <Route path="/practice" view=PracticePage/>
                <Route path="/garden" view=GardenPage/>
                <Route path="/observe/:invitation_code" view=ObserverPortal/>
            </Routes>
        </Router>
    }
}

#[component]
fn HomePage() -> impl IntoView {
    let navigate = use_navigate();
    
    view! {
        <div class="min-h-screen bg-gradient-to-br from-green-50 to-blue-50">
            <nav class="bg-white shadow-lg">
                <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div class="flex justify-between h-16">
                        <div class="flex items-center">
                            <h1 class="text-2xl font-bold text-green-700">"🌱 Taiwan Mandarin Garden"</h1>
                        </div>
                        <div class="flex items-center space-x-4">
                            <button
                                class="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700"
                                on:click=move |_| navigate("/login", Default::default())
                            >
                                "Login"
                            </button>
                            <button
                                class="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
                                on:click=move |_| navigate("/register", Default::default())
                            >
                                "Register"
                            </button>
                        </div>
                    </div>
                </div>
            </nav>
            
            <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
                <div class="text-center">
                    <h2 class="text-5xl font-bold text-gray-900 mb-4">
                        "Learn Taiwan Mandarin Through Voice"
                    </h2>
                    <p class="text-xl text-gray-600 mb-8">
                        "Master pronunciation with our innovative voice-controlled games and grow your garden!"
                    </p>
                    
                    <div class="bg-white rounded-lg shadow-xl p-8 max-w-2xl mx-auto">
                        <h3 class="text-2xl font-semibold mb-6">"Try 5 Words Free - No Registration!"</h3>
                        <p class="text-gray-600 mb-6">
                            "Experience our unique pronunciation-based learning system instantly"
                        </p>
                        
                        <button
                            class="bg-gradient-to-r from-green-500 to-blue-500 text-white text-xl px-8 py-4 rounded-lg hover:from-green-600 hover:to-blue-600 transform hover:scale-105 transition-all duration-200"
                            on:click=move |_| navigate("/trial", Default::default())
                        >
                            "🎯 Start Free Trial"
                        </button>
                        
                        <div class="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div class="text-center">
                                <div class="text-3xl mb-2">"🎤"</div>
                                <h4 class="font-semibold">"Voice Analysis"</h4>
                                <p class="text-sm text-gray-600">"Real-time pronunciation feedback"</p>
                            </div>
                            <div class="text-center">
                                <div class="text-3xl mb-2">"🎮"</div>
                                <h4 class="font-semibold">"Voice Games"</h4>
                                <p class="text-sm text-gray-600">"Control games with your voice"</p>
                            </div>
                            <div class="text-center">
                                <div class="text-3xl mb-2">"🌳"</div>
                                <h4 class="font-semibold">"3D Garden"</h4>
                                <p class="text-sm text-gray-600">"Watch your progress bloom"</p>
                            </div>
                        </div>
                    </div>
                    
                    <div class="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                        <FeatureCard
                            icon="🧠"
                            title="ADHD-Optimized"
                            description="Short sessions, instant feedback, and engaging gameplay designed for sustained attention"
                        />
                        <FeatureCard
                            icon="🇹🇼"
                            title="Authentic Taiwan Accent"
                            description="Learn the real Taiwan Mandarin pronunciation with regional variations"
                        />
                        <FeatureCard
                            icon="📱"
                            title="Offline-First"
                            description="Practice anywhere with offline mode and automatic cloud sync"
                        />
                    </div>
                </div>
            </main>
        </div>
    }
}

#[component]
fn FeatureCard(icon: &'static str, title: &'static str, description: &'static str) -> impl IntoView {
    view! {
        <div class="bg-white rounded-lg shadow-lg p-6">
            <div class="text-4xl mb-4 text-center">{icon}</div>
            <h3 class="text-xl font-semibold mb-2">{title}</h3>
            <p class="text-gray-600">{description}</p>
        </div>
    }
}

#[component]
fn RegisterPage() -> impl IntoView {
    view! {
        <div class="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 flex items-center justify-center">
            <div class="bg-white rounded-lg shadow-xl p-8 max-w-md w-full">
                <h2 class="text-3xl font-bold mb-6 text-center">"Create Your Account"</h2>
                <RegisterForm/>
            </div>
        </div>
    }
}

#[component]
fn LoginPage() -> impl IntoView {
    view! {
        <div class="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 flex items-center justify-center">
            <div class="bg-white rounded-lg shadow-xl p-8 max-w-md w-full">
                <h2 class="text-3xl font-bold mb-6 text-center">"Welcome Back"</h2>
                <LoginForm/>
            </div>
        </div>
    }
}

#[component]
fn DashboardPage() -> impl IntoView {
    view! {
        <div class="min-h-screen bg-gray-100">
            <Navigation/>
            <main class="max-w-7xl mx-auto px-4 py-8">
                <h1 class="text-3xl font-bold mb-8">"Your Learning Dashboard"</h1>
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div>
                        <DashboardStats/>
                    </div>
                    <div>
                        <InviteManager/>
                    </div>
                </div>
            </main>
        </div>
    }
}

#[component]
fn PracticePage() -> impl IntoView {
    view! {
        <div class="min-h-screen bg-gray-100">
            <Navigation/>
            <main class="max-w-7xl mx-auto px-4 py-8">
                <h1 class="text-3xl font-bold mb-8">"Practice Session"</h1>
                <PracticeSession/>
            </main>
        </div>
    }
}

#[component]
fn GardenPage() -> impl IntoView {
    view! {
        <div class="min-h-screen bg-gray-100">
            <Navigation/>
            <main class="max-w-7xl mx-auto px-4 py-8">
                <h1 class="text-3xl font-bold mb-8">"Your Progress Garden"</h1>
                <Garden3D/>
            </main>
        </div>
    }
}