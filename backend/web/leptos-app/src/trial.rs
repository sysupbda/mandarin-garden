use leptos::*;
use leptos_router::*;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::JsFuture;
use web_sys::{AudioContext, MediaStreamConstraints, MediaStream};
use crate::audio::{AudioRecorder, PronunciationAnalyzer};
use crate::api::ApiClient;
use crate::state::TrialState;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
struct TrialWord {
    id: String,
    traditional: String,
    bopomofo: String,
    pinyin: String,
    english: String,
    audio_url: String,
}

impl TrialWord {
    fn nihao_words() -> Vec<Self> {
        vec![
            TrialWord {
                id: "trial_1".to_string(),
                traditional: "你好".to_string(),
                bopomofo: "ㄋㄧˇ ㄏㄠˇ".to_string(),
                pinyin: "nǐ hǎo".to_string(),
                english: "Hello".to_string(),
                audio_url: "/audio/ni-hao.mp3".to_string(),
            },
            TrialWord {
                id: "trial_2".to_string(),
                traditional: "謝謝".to_string(),
                bopomofo: "ㄒㄧㄝˋ ㄒㄧㄝˋ".to_string(),
                pinyin: "xiè xiè".to_string(),
                english: "Thank you".to_string(),
                audio_url: "/audio/xie-xie.mp3".to_string(),
            },
            TrialWord {
                id: "trial_3".to_string(),
                traditional: "再見".to_string(),
                bopomofo: "ㄗㄞˋ ㄐㄧㄢˋ".to_string(),
                pinyin: "zài jiàn".to_string(),
                english: "Goodbye".to_string(),
                audio_url: "/audio/zai-jian.mp3".to_string(),
            },
            TrialWord {
                id: "trial_4".to_string(),
                traditional: "請".to_string(),
                bopomofo: "ㄑㄧㄥˇ".to_string(),
                pinyin: "qǐng".to_string(),
                english: "Please".to_string(),
                audio_url: "/audio/qing.mp3".to_string(),
            },
            TrialWord {
                id: "trial_5".to_string(),
                traditional: "對不起".to_string(),
                bopomofo: "ㄉㄨㄟˋ ㄅㄨˋ ㄑㄧˇ".to_string(),
                pinyin: "duì bù qǐ".to_string(),
                english: "Sorry".to_string(),
                audio_url: "/audio/dui-bu-qi.mp3".to_string(),
            },
        ]
    }
}

#[component]
pub fn TrialMode() -> impl IntoView {
    let words = TrialWord::nihao_words();
    let (current_index, set_current_index) = create_signal(0);
    let (is_recording, set_is_recording) = create_signal(false);
    let (accuracy_score, set_accuracy_score) = create_signal(None::<f32>);
    let (attempts, set_attempts) = create_signal(0);
    let (completed_words, set_completed_words) = create_signal(Vec::<(String, f32)>::new());
    let (show_registration, set_show_registration) = create_signal(false);
    
    let current_word = create_memo(move |_| {
        words.get(current_index.get()).cloned()
    });
    
    let play_audio = move |_| {
        if let Some(word) = current_word.get() {
            spawn_local(async move {
                let window = web_sys::window().unwrap();
                let document = window.document().unwrap();
                let audio = document.create_element("audio").unwrap()
                    .dyn_into::<web_sys::HtmlAudioElement>().unwrap();
                audio.set_src(&word.audio_url);
                let _ = audio.play();
            });
        }
    };
    
    let start_recording = move |_| {
        set_is_recording.set(true);
        set_accuracy_score.set(None);
        
        spawn_local(async move {
            // Request microphone access
            let navigator = web_sys::window().unwrap().navigator();
            let media_devices = navigator.media_devices().unwrap();
            
            let mut constraints = MediaStreamConstraints::new();
            constraints.audio(&js_sys::Boolean::from(true));
            
            let stream_promise = media_devices.get_user_media_with_constraints(&constraints).unwrap();
            let stream = JsFuture::from(stream_promise).await.unwrap()
                .dyn_into::<MediaStream>().unwrap();
            
            // Create audio context
            let audio_context = AudioContext::new().unwrap();
            let source = audio_context.create_media_stream_source(&stream).unwrap();
            
            // Record for 3 seconds
            gloo::timers::future::TimeoutFuture::new(3000).await;
            
            // Stop recording
            let tracks = stream.get_tracks();
            for i in 0..tracks.length() {
                if let Some(track) = tracks.get(i) {
                    track.dyn_into::<web_sys::MediaStreamTrack>().unwrap().stop();
                }
            }
            
            // Simulate pronunciation analysis (in real app, would send to backend)
            let simulated_accuracy = 0.5 + (js_sys::Math::random() * 0.5);
            set_accuracy_score.set(Some(simulated_accuracy as f32));
            set_is_recording.set(false);
            set_attempts.update(|a| *a += 1);
            
            // If accuracy is good enough, mark as completed
            if simulated_accuracy > 0.7 {
                set_completed_words.update(|words| {
                    if let Some(word) = current_word.get_untracked() {
                        words.push((word.traditional, simulated_accuracy as f32));
                    }
                });
                
                // Move to next word or show registration
                if current_index.get_untracked() < 4 {
                    set_current_index.update(|i| *i += 1);
                    set_attempts.set(0);
                    set_accuracy_score.set(None);
                } else {
                    set_show_registration.set(true);
                }
            }
        });
    };
    
    view! {
        <div class="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 p-8">
            <div class="max-w-4xl mx-auto">
                <div class="bg-white rounded-lg shadow-xl p-8">
                    <div class="flex justify-between items-center mb-8">
                        <h1 class="text-3xl font-bold">"Free Trial - 5 Basic Words"</h1>
                        <div class="text-lg font-semibold">
                            {move || format!("Word {} of 5", current_index.get() + 1)}
                        </div>
                    </div>
                    
                    // Progress bar
                    <div class="w-full bg-gray-200 rounded-full h-3 mb-8">
                        <div
                            class="bg-gradient-to-r from-green-500 to-blue-500 h-3 rounded-full transition-all duration-500"
                            style:width=move || format!("{}%", (current_index.get() + 1) * 20)
                        />
                    </div>
                    
                    {move || {
                        if show_registration.get() {
                            view! {
                                <TrialCompletionScreen completed_words=completed_words.get()/>
                            }
                        } else if let Some(word) = current_word.get() {
                            view! {
                                <WordPractice
                                    word=word
                                    is_recording=is_recording
                                    accuracy_score=accuracy_score
                                    attempts=attempts
                                    on_play_audio=play_audio
                                    on_record=start_recording
                                />
                            }
                        } else {
                            view! {
                                <div>"Loading..."</div>
                            }
                        }
                    }}
                </div>
            </div>
        </div>
    }
}

#[component]
fn WordPractice(
    word: TrialWord,
    is_recording: ReadSignal<bool>,
    accuracy_score: ReadSignal<Option<f32>>,
    attempts: ReadSignal<u32>,
    on_play_audio: impl Fn(web_sys::MouseEvent) + 'static,
    on_record: impl Fn(web_sys::MouseEvent) + 'static,
) -> impl IntoView {
    view! {
        <div class="text-center">
            // Word display
            <div class="mb-8">
                <div class="text-6xl font-bold mb-4">{word.traditional}</div>
                <div class="text-2xl text-gray-600 mb-2">{word.bopomofo}</div>
                <div class="text-xl text-gray-500 mb-2">{word.pinyin}</div>
                <div class="text-lg text-gray-700">{word.english}</div>
            </div>
            
            // Audio controls
            <div class="flex justify-center gap-4 mb-8">
                <button
                    class="bg-blue-500 text-white px-6 py-3 rounded-lg hover:bg-blue-600 flex items-center gap-2"
                    on:click=on_play_audio
                >
                    "🔊 Play Audio"
                </button>
                
                <button
                    class=move || {
                        if is_recording.get() {
                            "bg-red-500 text-white px-6 py-3 rounded-lg animate-pulse"
                        } else {
                            "bg-green-500 text-white px-6 py-3 rounded-lg hover:bg-green-600"
                        }
                    }
                    on:click=on_record
                    disabled=is_recording
                >
                    {move || if is_recording.get() {
                        "🎤 Recording..."
                    } else {
                        "🎤 Record Pronunciation"
                    }}
                </button>
            </div>
            
            // Accuracy feedback
            {move || accuracy_score.get().map(|score| {
                let percentage = (score * 100.0) as u32;
                let color = if score >= 0.8 {
                    "text-green-600"
                } else if score >= 0.6 {
                    "text-yellow-600"
                } else {
                    "text-red-600"
                };
                
                view! {
                    <div class="mb-4">
                        <div class=format!("text-2xl font-bold {}", color)>
                            {format!("Accuracy: {}%", percentage)}
                        </div>
                        <div class="mt-2">
                            {if score >= 0.7 {
                                "✅ Great job! Moving to next word..."
                            } else if attempts.get() < 3 {
                                "Try again! Listen carefully to the tones."
                            } else {
                                "Keep practicing! You can skip to the next word."
                            }}
                        </div>
                    </div>
                }
            })}
            
            // Visual waveform placeholder
            <div class="bg-gray-100 rounded-lg h-32 flex items-center justify-center">
                <canvas id="waveform" class="w-full h-full"/>
            </div>
        </div>
    }
}

#[component]
fn TrialCompletionScreen(completed_words: Vec<(String, f32)>) -> impl IntoView {
    let navigate = use_navigate();
    let average_accuracy = completed_words.iter()
        .map(|(_, score)| score)
        .sum::<f32>() / completed_words.len() as f32;
    
    view! {
        <div class="text-center">
            <div class="text-4xl mb-4">"🎉"</div>
            <h2 class="text-3xl font-bold mb-4">"Trial Completed!"</h2>
            
            <div class="bg-green-50 rounded-lg p-6 mb-6">
                <h3 class="text-xl font-semibold mb-4">"Your Results"</h3>
                <div class="space-y-2">
                    {completed_words.into_iter().map(|(word, score)| {
                        view! {
                            <div class="flex justify-between items-center">
                                <span class="font-medium">{word}</span>
                                <span class="text-green-600">{format!("{}%", (score * 100.0) as u32)}</span>
                            </div>
                        }
                    }).collect_view()}
                </div>
                <div class="mt-4 pt-4 border-t">
                    <div class="text-lg font-semibold">
                        {format!("Average: {}%", (average_accuracy * 100.0) as u32)}
                    </div>
                </div>
            </div>
            
            <div class="bg-blue-50 rounded-lg p-6 mb-6">
                <h3 class="text-xl font-semibold mb-2">"Continue Your Journey!"</h3>
                <p class="text-gray-700 mb-4">
                    "Register now to unlock thousands of words, voice-controlled games, and grow your progress garden!"
                </p>
                <ul class="text-left space-y-2 mb-4">
                    <li>"✅ Unlimited vocabulary"</li>
                    <li>"✅ Voice-controlled games"</li>
                    <li>"✅ 3D progress garden"</li>
                    <li>"✅ Personalized learning"</li>
                    <li>"✅ Offline mode with sync"</li>
                </ul>
            </div>
            
            <div class="flex justify-center gap-4">
                <button
                    class="bg-green-600 text-white px-8 py-3 rounded-lg hover:bg-green-700 text-lg"
                    on:click=move |_| navigate("/register", Default::default())
                >
                    "Create Free Account"
                </button>
                <button
                    class="bg-gray-300 text-gray-700 px-8 py-3 rounded-lg hover:bg-gray-400"
                    on:click=move |_| navigate("/", Default::default())
                >
                    "Maybe Later"
                </button>
            </div>
        </div>
    }
}