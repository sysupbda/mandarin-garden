use leptos::*;

#[component]
pub fn Card(
    children: Children,
    #[prop(optional)] title: Option<&'static str>,
    #[prop(optional)] icon: Option<&'static str>,
    #[prop(optional)] class: Option<&'static str>,
) -> impl IntoView {
    let card_classes = format!(
        "bg-white rounded-lg shadow p-6 {}",
        class.unwrap_or("")
    );
    
    view! {
        <div class={card_classes}>
            {if title.is_some() || icon.is_some() {
                view! {
                    <div class="flex items-center justify-between mb-4">
                        {title.map(|t| view! {
                            <h3 class="text-lg font-semibold">{t}</h3>
                        })}
                        {icon.map(|i| view! {
                            <div class="text-3xl">{i}</div>
                        })}
                    </div>
                }.into_view()
            } else {
                view! {}.into_view()
            }}
            <div class="card-content">
                {children()}
            </div>
        </div>
    }
}