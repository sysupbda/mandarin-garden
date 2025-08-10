use leptos::*;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum InputType {
    Text,
    Email,
    Password,
}

impl InputType {
    fn as_str(&self) -> &'static str {
        match self {
            InputType::Text => "text",
            InputType::Email => "email",
            InputType::Password => "password",
        }
    }
}

#[component]
pub fn FormInput(
    input_type: InputType,
    label: &'static str,
    value: ReadSignal<String>,
    on_change: WriteSignal<String>,
    #[prop(optional)] placeholder: Option<&'static str>,
    #[prop(optional)] required: bool,
    #[prop(optional)] error: Option<String>,
    #[prop(optional)] class: Option<&'static str>,
) -> impl IntoView {
    let input_id = format!("input-{}", label.to_lowercase().replace(' ', "-"));
    let error_id = format!("{}-error", input_id);
    
    view! {
        <div class={class.unwrap_or("mb-4")}>
            <label 
                for={input_id.clone()}
                class="block text-sm font-medium mb-2"
            >
                {label}
                {if required { " *" } else { "" }}
            </label>
            <input
                type={input_type.as_str()}
                id={input_id.clone()}
                class={if error.is_some() {
                    "w-full px-3 py-2 border border-red-500 rounded focus:outline-none focus:ring-2 focus:ring-red-500"
                } else {
                    "w-full px-3 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-green-500"
                }}
                prop:value=value
                on:input=move |ev| on_change.set(event_target_value(&ev))
                placeholder={placeholder.unwrap_or("")}
                required={required}
                aria-invalid={error.is_some().to_string()}
                aria-describedby={if error.is_some() { error_id.clone() } else { String::new() }}
            />
            {error.map(|e| view! {
                <span 
                    id={error_id}
                    class="text-red-600 text-sm mt-1 block"
                    role="alert"
                >
                    {e}
                </span>
            })}
        </div>
    }
}