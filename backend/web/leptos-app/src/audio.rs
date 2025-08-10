use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use web_sys::{AudioContext, AnalyserNode, MediaStream};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone)]
pub struct AudioRecorder {
    context: AudioContext,
    analyser: AnalyserNode,
    is_recording: bool,
}

impl AudioRecorder {
    pub fn new() -> Result<Self, JsValue> {
        let context = AudioContext::new()?;
        let analyser = context.create_analyser()?;
        analyser.set_fft_size(2048);
        
        Ok(Self {
            context,
            analyser,
            is_recording: false,
        })
    }
    
    pub fn start_recording(&mut self, stream: &MediaStream) -> Result<(), JsValue> {
        let source = self.context.create_media_stream_source(stream)?;
        source.connect_with_audio_node(&self.analyser)?;
        self.is_recording = true;
        Ok(())
    }
    
    pub fn stop_recording(&mut self) {
        self.is_recording = false;
    }
    
    pub fn get_frequency_data(&self) -> Vec<u8> {
        let buffer_length = self.analyser.frequency_bin_count();
        let mut data = vec![0u8; buffer_length as usize];
        self.analyser.get_byte_frequency_data(&mut data);
        data
    }
    
    pub fn get_waveform_data(&self) -> Vec<u8> {
        let buffer_length = self.analyser.frequency_bin_count();
        let mut data = vec![0u8; buffer_length as usize];
        self.analyser.get_byte_time_domain_data(&mut data);
        data
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PronunciationAnalysis {
    pub overall_accuracy: f32,
    pub tone_accuracy: f32,
    pub consonant_accuracy: f32,
    pub rhythm_score: f32,
    pub feedback: Vec<String>,
}

pub struct PronunciationAnalyzer;

impl PronunciationAnalyzer {
    pub fn analyze_wasm(audio_data: &[u8], expected_word: &str) -> PronunciationAnalysis {
        // In a real implementation, this would use WebAssembly-compiled
        // pronunciation analysis algorithms
        
        // For now, simulate analysis
        let random = js_sys::Math::random() as f32;
        let base_accuracy = 0.5 + random * 0.5;
        
        let mut feedback = Vec::new();
        
        if base_accuracy < 0.7 {
            feedback.push("Pay attention to the tones".to_string());
        }
        if base_accuracy < 0.8 {
            feedback.push("Try to match the rhythm more closely".to_string());
        }
        if base_accuracy >= 0.9 {
            feedback.push("Excellent pronunciation!".to_string());
        }
        
        PronunciationAnalysis {
            overall_accuracy: base_accuracy,
            tone_accuracy: base_accuracy * 0.9,
            consonant_accuracy: base_accuracy * 1.1,
            rhythm_score: base_accuracy * 0.95,
            feedback,
        }
    }
    
    pub fn visualize_waveform(canvas_id: &str, waveform_data: &[u8]) {
        let window = web_sys::window().unwrap();
        let document = window.document().unwrap();
        
        if let Some(canvas) = document.get_element_by_id(canvas_id) {
            if let Ok(canvas) = canvas.dyn_into::<web_sys::HtmlCanvasElement>() {
                if let Ok(context) = canvas.get_context("2d").unwrap()
                    .dyn_into::<web_sys::CanvasRenderingContext2d>() 
                {
                    let width = canvas.width() as f64;
                    let height = canvas.height() as f64;
                    
                    // Clear canvas
                    context.clear_rect(0.0, 0.0, width, height);
                    
                    // Draw waveform
                    context.begin_path();
                    context.set_stroke_style(&JsValue::from_str("#10b981"));
                    context.set_line_width(2.0);
                    
                    let slice_width = width / waveform_data.len() as f64;
                    let mut x = 0.0;
                    
                    for (i, &value) in waveform_data.iter().enumerate() {
                        let y = (value as f64 / 255.0) * height;
                        
                        if i == 0 {
                            context.move_to(x, y);
                        } else {
                            context.line_to(x, y);
                        }
                        
                        x += slice_width;
                    }
                    
                    context.stroke();
                }
            }
        }
    }
}