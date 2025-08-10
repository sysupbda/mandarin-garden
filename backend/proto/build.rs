use std::io::Result;

fn main() -> Result<()> {
    // Compile protobuf files
    prost_build::Config::new()
        .bytes(&["."])
        .protoc_arg("--experimental_allow_proto3_optional")
        .compile_protos(
            &[
                "events.proto",
                "streams.proto",
            ],
            &["./"],
        )?;
    
    println!("cargo:rerun-if-changed=events.proto");
    println!("cargo:rerun-if-changed=streams.proto");
    
    Ok(())
}