use leptos::*;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum ButtonVariant {
    Primary,
    Secondary,
    Danger,
}

impl ButtonVariant {
    fn classes(&self) -> &'static str {
        match self {
            ButtonVariant::Primary => "bg-green-600 text-white hover:bg-green-700",
            ButtonVariant::Secondary => "bg-gray-200 text-gray-800 hover:bg-gray-300",
            ButtonVariant::Danger => "bg-red-600 text-white hover:bg-red-700",
        }
    }
}

#[component]
pub fn Button<F>(
    variant: ButtonVariant,
    on_click: F,
    children: Children,
    #[prop(optional)] loading: bool,
    #[prop(optional)] disabled: bool,
    #[prop(optional)] full_width: bool,
    #[prop(optional)] class: Option<&'static str>,
) -> impl IntoView
where
    F: Fn(web_sys::MouseEvent) + 'static,
{
    let is_disabled = disabled || loading;
    
    let base_classes = "py-2 px-4 rounded transition-colors duration-200 font-medium";
    let width_class = if full_width { "w-full" } else { "" };
    let state_classes = if is_disabled { "opacity-50 cursor-not-allowed" } else { "" };
    
    let button_classes = format!(
        "{} {} {} {} {}",
        base_classes,
        variant.classes(),
        width_class,
        state_classes,
        class.unwrap_or("")
    );
    
    view! {
        <button
            type="button"
            class={button_classes}
            disabled={is_disabled}
            on:click=move |ev| {
                if !is_disabled {
                    on_click(ev);
                }
            }
        >
            {if loading {
                view! {
                    <span class="inline-flex items-center">
                        <svg class="animate-spin -ml-1 mr-2 h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        {children()}
                    </span>
                }.into_view()
            } else {
                children().into_view()
            }}
        </button>
    }
}