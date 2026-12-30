// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "LingoBarMac",
    platforms: [
        .macOS(.v13)
    ],
    products: [
        .executable(name: "LingoBarMac", targets: ["LingoBarMac"])
    ],
    targets: [
        .executableTarget(
            name: "LingoBarMac",
            resources: [
                .copy("Resources/cards.json")
            ]
        )
    ]
)
