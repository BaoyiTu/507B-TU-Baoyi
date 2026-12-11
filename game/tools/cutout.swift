// cutout.swift —— 用 macOS Vision 的前景分割把鱼从背景里抠出来
// 用法: swift cutout.swift 输入.jpg 输出.png
// 多主体时只保留面积最大的那个（避免把背景里的其他鱼也抠进来）

import Foundation
import Vision
import CoreImage
import CoreVideo

func maskArea(_ buffer: CVPixelBuffer) -> Int {
    CVPixelBufferLockBaseAddress(buffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
    guard let base = CVPixelBufferGetBaseAddress(buffer) else { return 0 }
    let w = CVPixelBufferGetWidth(buffer)
    let h = CVPixelBufferGetHeight(buffer)
    let stride = CVPixelBufferGetBytesPerRow(buffer)
    let ptr = base.assumingMemoryBound(to: UInt8.self)
    var count = 0
    for y in 0..<h {
        let row = ptr.advanced(by: y * stride)
        for x in 0..<w where row[x] > 127 { count += 1 }
    }
    return count
}

let args = CommandLine.arguments
guard args.count >= 3 else {
    FileHandle.standardError.write("usage: cutout <in> <out>\n".data(using: .utf8)!)
    exit(1)
}
let inURL = URL(fileURLWithPath: args[1])
let outURL = URL(fileURLWithPath: args[2])

guard let source = CIImage(contentsOf: inURL) else {
    FileHandle.standardError.write("cannot read image\n".data(using: .utf8)!)
    exit(2)
}

let handler = VNImageRequestHandler(ciImage: source, options: [:])
let request = VNGenerateForegroundInstanceMaskRequest()

do {
    try handler.perform([request])
    guard let observation = request.results?.first else {
        FileHandle.standardError.write("no foreground\n".data(using: .utf8)!)
        exit(3)
    }

    // 逐个实例生成蒙版，取像素面积最大的
    var best: CVPixelBuffer?
    var bestArea = 0
    for index in observation.allInstances {
        guard let buffer = try? observation.generateScaledMaskForImage(forInstances: IndexSet(integer: index), from: handler) else { continue }
        let area = maskArea(buffer)
        if area > bestArea {
            bestArea = area
            best = buffer
        }
    }
    guard let maskBuffer = best else {
        FileHandle.standardError.write("no mask\n".data(using: .utf8)!)
        exit(4)
    }

    let mask = CIImage(cvPixelBuffer: maskBuffer)
    let blend = CIFilter(name: "CIBlendWithMask")!
    blend.setValue(source, forKey: kCIInputImageKey)
    blend.setValue(CIImage(color: .clear).cropped(to: source.extent), forKey: kCIInputBackgroundImageKey)
    blend.setValue(mask, forKey: kCIInputMaskImageKey)

    guard let output = blend.outputImage else { exit(5) }
    let context = CIContext(options: [.useSoftwareRenderer: false])
    let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!
    try context.writePNGRepresentation(of: output, to: outURL, format: .RGBA8, colorSpace: colorSpace, options: [:])

    let w = Int(source.extent.width)
    let h = Int(source.extent.height)
    print("ok \(w)x\(h) instances=\(observation.allInstances.count) area=\(bestArea)")
} catch {
    FileHandle.standardError.write("vision error: \(error)\n".data(using: .utf8)!)
    exit(6)
}
