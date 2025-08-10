// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "TaiwanMandarinCore",
    platforms: [
        .iOS(.v17),
        .macOS(.v14)
    ],
    products: [
        .library(
            name: "TaiwanMandarinCore",
            targets: ["TaiwanMandarinCore"]),
    ],
    dependencies: [
        // AWS SDK for DynamoDB access
        .package(url: "https://github.com/aws-amplify/aws-sdk-ios.git", from: "2.34.0"),
        // JSON handling
        .package(url: "https://github.com/apple/swift-protobuf.git", from: "1.25.0"),
        // Anthropic Claude API
        .package(url: "https://github.com/jamesrochabrun/SwiftAnthropic.git", from: "1.8.0"),
        // OpenAI API
        .package(url: "https://github.com/MacPaw/OpenAI.git", from: "0.3.0"),
        // Local LLM support
        .package(url: "https://github.com/eastriverlee/LLM.swift.git", from: "1.15.0"),
    ],
    targets: [
        .target(
            name: "TaiwanMandarinCore",
            dependencies: [
                .product(name: "AWSCore", package: "aws-sdk-ios"),
                .product(name: "AWSDynamoDB", package: "aws-sdk-ios"),
                .product(name: "SwiftProtobuf", package: "swift-protobuf"),
                .product(name: "SwiftAnthropic", package: "SwiftAnthropic"),
                .product(name: "OpenAI", package: "OpenAI"),
                .product(name: "LLM", package: "LLM.swift"),
            ],
            path: "Sources/TaiwanMandarinCore"
        ),
        .testTarget(
            name: "TaiwanMandarinCoreTests",
            dependencies: ["TaiwanMandarinCore"],
            path: "Tests/TaiwanMandarinCoreTests"
        ),
    ]
)