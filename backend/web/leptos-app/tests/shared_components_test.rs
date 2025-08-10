#[cfg(test)]
mod error_display_tests {
    use leptos::*;
    use leptos_dom::Mountable;
    use web_sys::wasm_bindgen::JsCast;
    use taiwan_garden_leptos::components::shared::ErrorDisplay;

    #[test]
    fn test_error_display_renders_message() {
        let runtime = create_runtime();
        
        let error_message = "This is an error message";
        let view = view! {
            <ErrorDisplay message=error_message />
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        let content = container.inner_html();
        assert!(content.contains(error_message));
        assert!(content.contains("bg-red-100"));
        assert!(content.contains("text-red-700"));
        
        runtime.dispose();
    }

    #[test]
    fn test_error_display_with_optional_none() {
        let runtime = create_runtime();
        
        let error: Option<String> = None;
        let view = view! {
            <ErrorDisplay message=error />
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        let content = container.inner_html();
        assert!(content.is_empty() || content == "<!---->"); // Should render nothing
        
        runtime.dispose();
    }

    #[test]
    fn test_error_display_with_optional_some() {
        let runtime = create_runtime();
        
        let error = Some("Error occurred".to_string());
        let view = view! {
            <ErrorDisplay message=error />
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        let content = container.inner_html();
        assert!(content.contains("Error occurred"));
        assert!(content.contains("bg-red-100"));
        
        runtime.dispose();
    }

    #[test]
    fn test_error_display_accessibility() {
        let runtime = create_runtime();
        
        let error_message = "Validation failed";
        let view = view! {
            <ErrorDisplay message=error_message />
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        // Check for proper ARIA attributes
        let error_elem = container.query_selector("[role='alert']").unwrap();
        assert!(error_elem.is_some());
        
        let error_elem = error_elem.unwrap();
        assert_eq!(
            error_elem.get_attribute("aria-live").unwrap_or_default(),
            "polite"
        );
        
        runtime.dispose();
    }
}

#[cfg(test)]
mod form_input_tests {
    use leptos::*;
    use leptos_dom::Mountable;
    use taiwan_garden_leptos::components::shared::{FormInput, InputType};

    #[test]
    fn test_form_input_text_type() {
        let runtime = create_runtime();
        let (value, set_value) = create_signal(String::new());
        
        let view = view! {
            <FormInput
                input_type=InputType::Text
                label="Username"
                value=value
                on_change=set_value
                placeholder="Enter username"
            />
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        let input = container.query_selector("input[type='text']").unwrap();
        assert!(input.is_some());
        
        let label = container.query_selector("label").unwrap();
        assert!(label.is_some());
        assert!(container.inner_html().contains("Username"));
        
        runtime.dispose();
    }

    #[test]
    fn test_form_input_email_type() {
        let runtime = create_runtime();
        let (value, set_value) = create_signal(String::new());
        
        let view = view! {
            <FormInput
                input_type=InputType::Email
                label="Email"
                value=value
                on_change=set_value
                required=true
            />
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        let input = container.query_selector("input[type='email']").unwrap().unwrap();
        assert!(input.has_attribute("required"));
        
        runtime.dispose();
    }

    #[test]
    fn test_form_input_password_type() {
        let runtime = create_runtime();
        let (value, set_value) = create_signal(String::new());
        
        let view = view! {
            <FormInput
                input_type=InputType::Password
                label="Password"
                value=value
                on_change=set_value
            />
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        let input = container.query_selector("input[type='password']").unwrap();
        assert!(input.is_some());
        
        runtime.dispose();
    }

    #[test]
    fn test_form_input_with_error() {
        let runtime = create_runtime();
        let (value, set_value) = create_signal(String::new());
        
        let view = view! {
            <FormInput
                input_type=InputType::Email
                label="Email"
                value=value
                on_change=set_value
                error=Some("Invalid email format")
            />
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        assert!(container.inner_html().contains("Invalid email format"));
        assert!(container.inner_html().contains("text-red"));
        
        runtime.dispose();
    }
}

#[cfg(test)]
mod button_tests {
    use leptos::*;
    use leptos_dom::Mountable;
    use taiwan_garden_leptos::components::shared::{Button, ButtonVariant};

    #[test]
    fn test_button_primary_variant() {
        let runtime = create_runtime();
        
        let view = view! {
            <Button
                variant=ButtonVariant::Primary
                on_click=move |_| {}
            >
                "Click Me"
            </Button>
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        assert!(container.inner_html().contains("Click Me"));
        assert!(container.inner_html().contains("bg-green-600"));
        
        runtime.dispose();
    }

    #[test]
    fn test_button_secondary_variant() {
        let runtime = create_runtime();
        
        let view = view! {
            <Button
                variant=ButtonVariant::Secondary
                on_click=move |_| {}
            >
                "Cancel"
            </Button>
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        assert!(container.inner_html().contains("bg-gray-200"));
        
        runtime.dispose();
    }

    #[test]
    fn test_button_loading_state() {
        let runtime = create_runtime();
        
        let view = view! {
            <Button
                variant=ButtonVariant::Primary
                loading=true
                on_click=move |_| {}
            >
                "Submit"
            </Button>
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        let button = container.query_selector("button").unwrap().unwrap();
        assert!(button.has_attribute("disabled"));
        assert!(container.inner_html().contains("opacity-50"));
        
        runtime.dispose();
    }

    #[test]
    fn test_button_disabled_state() {
        let runtime = create_runtime();
        
        let view = view! {
            <Button
                variant=ButtonVariant::Primary
                disabled=true
                on_click=move |_| {}
            >
                "Disabled Button"
            </Button>
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        let button = container.query_selector("button").unwrap().unwrap();
        assert!(button.has_attribute("disabled"));
        
        runtime.dispose();
    }

    #[test]
    fn test_button_full_width() {
        let runtime = create_runtime();
        
        let view = view! {
            <Button
                variant=ButtonVariant::Primary
                full_width=true
                on_click=move |_| {}
            >
                "Full Width"
            </Button>
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        assert!(container.inner_html().contains("w-full"));
        
        runtime.dispose();
    }
}

#[cfg(test)]
mod card_tests {
    use leptos::*;
    use leptos_dom::Mountable;
    use taiwan_garden_leptos::components::shared::Card;

    #[test]
    fn test_card_with_title_and_content() {
        let runtime = create_runtime();
        
        let view = view! {
            <Card title="Card Title">
                <p>"Card content goes here"</p>
            </Card>
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        assert!(container.inner_html().contains("Card Title"));
        assert!(container.inner_html().contains("Card content goes here"));
        assert!(container.inner_html().contains("bg-white"));
        assert!(container.inner_html().contains("rounded-lg"));
        assert!(container.inner_html().contains("shadow"));
        
        runtime.dispose();
    }

    #[test]
    fn test_card_with_icon() {
        let runtime = create_runtime();
        
        let view = view! {
            <Card title="Stats" icon="📊">
                <p>"123"</p>
            </Card>
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        assert!(container.inner_html().contains("📊"));
        assert!(container.inner_html().contains("Stats"));
        
        runtime.dispose();
    }

    #[test]
    fn test_card_without_title() {
        let runtime = create_runtime();
        
        let view = view! {
            <Card>
                <p>"Simple card content"</p>
            </Card>
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        assert!(container.inner_html().contains("Simple card content"));
        assert!(container.inner_html().contains("bg-white"));
        
        runtime.dispose();
    }

    #[test]
    fn test_card_with_custom_class() {
        let runtime = create_runtime();
        
        let view = view! {
            <Card class="custom-class">
                <p>"Content"</p>
            </Card>
        };
        
        let container = leptos_dom::document().create_element("div").unwrap();
        view.mount(&container);
        
        assert!(container.inner_html().contains("custom-class"));
        
        runtime.dispose();
    }
}