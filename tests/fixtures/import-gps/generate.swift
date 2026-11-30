// macOS : swift tests/fixtures/import-gps/generate.swift tests/fixtures/import-gps
// Images synthétiques unies ; aucune photographie ni métadonnée personnelle.
import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let directory = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "."
let context = CGContext(data: nil, width: 1000, height: 750, bitsPerComponent: 8, bytesPerRow: 0,
  space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
context.setFillColor(CGColor(red: 0.12, green: 0.45, blue: 0.65, alpha: 1))
context.fill(CGRect(x: 0, y: 0, width: 1000, height: 750))
let metadata: [String: Any] = [
  kCGImagePropertyExifDictionary as String: [kCGImagePropertyExifDateTimeOriginal as String: "2024:05:12 14:03:22"],
  kCGImagePropertyGPSDictionary as String: [
    kCGImagePropertyGPSLatitude as String: 48.857, kCGImagePropertyGPSLatitudeRef as String: "N",
    kCGImagePropertyGPSLongitude as String: 2.349, kCGImagePropertyGPSLongitudeRef as String: "E"
  ]
]
for (ext, type) in [("jpg", UTType.jpeg), ("heic", UTType.heic), ("png", UTType.png)] {
  let url = URL(fileURLWithPath: directory).appendingPathComponent("parisgo-gps-48.857-2.349.\(ext)")
  let destination = CGImageDestinationCreateWithURL(url as CFURL, type.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(destination, context.makeImage()!, metadata as CFDictionary)
  precondition(CGImageDestinationFinalize(destination))
}
