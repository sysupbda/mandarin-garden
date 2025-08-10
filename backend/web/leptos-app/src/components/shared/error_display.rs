use leptos::*;

#[component]
pub fn ErrorDisplay<T>(message: T) -> impl IntoView
where
    T: Into<MaybeSignal<Option<String>>> + 'static,
{
    let message = message.into();
    
    view! {
        {move || {
            message.get().map(|msg| {
                view! {
                    <div 
                        class="bg-red-100 text-red-700 p-3 rounded mb-4"
                        role="alert"
                        aria-live="polite"
                    >
                        {msg}
                    </div>
                }
            })
        }}
    }
}