import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

// macOS : swift tests/fixtures/import-gps/generate-multi.swift tests/fixtures/import-gps/secondary-gps.heic
let path = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "/tmp/parisgo-review-multi.heic"
let context = CGContext(data: nil, width: 100, height: 75, bitsPerComponent: 8, bytesPerRow: 0,
  space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
context.setFillColor(CGColor(red: 0.1, green: 0.4, blue: 0.6, alpha: 1))
context.fill(CGRect(x: 0, y: 0, width: 100, height: 75))
let image = context.makeImage()!
let metadata: [String: Any] = [kCGImagePropertyGPSDictionary as String: [
  kCGImagePropertyGPSLatitude as String: 48.857, kCGImagePropertyGPSLatitudeRef as String: "N",
  kCGImagePropertyGPSLongitude as String: 2.349, kCGImagePropertyGPSLongitudeRef as String: "E"
]]
let destination = CGImageDestinationCreateWithURL(URL(fileURLWithPath: path) as CFURL, UTType.heic.identifier as CFString, 2, nil)!
CGImageDestinationAddImage(destination, image, [:] as CFDictionary)
CGImageDestinationAddImage(destination, image, metadata as CFDictionary)
precondition(CGImageDestinationFinalize(destination))
let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil)!
print("ImageIO image count:", CGImageSourceGetCount(source))
for index in 0..<CGImageSourceGetCount(source) {
 let properties = CGImageSourceCopyPropertiesAtIndex(source, index, nil)! as NSDictionary
 print("ImageIO GPS for image", index, ":", properties[kCGImagePropertyGPSDictionary] ?? "absent")
}
