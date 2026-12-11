#import "LBVoiceModel.h"

#include <array>
#include <memory>
#include <vector>

#include <onnxruntime/onnxruntime_cxx_api.h>

static NSError *LBError(const char *message) {
  return [NSError errorWithDomain:@"LightbulbVoice" code:1 userInfo:@{NSLocalizedDescriptionKey : @(message)}];
}

@implementation LBVoiceModel {
  std::unique_ptr<Ort::Env> _env;
  std::unique_ptr<Ort::Session> _session;
}

- (nullable instancetype)initWithPath:(NSString *)path error:(NSError **)error {
  if (!(self = [super init])) {
    return nil;
  }
  try {
    _env = std::make_unique<Ort::Env>(ORT_LOGGING_LEVEL_ERROR, "lightbulb");
    Ort::SessionOptions options;
    // iPhones have two fast cores; waiting on the slow ones is no quicker.
    options.SetIntraOpNumThreads(2);
    // Keeps the weights squeezed until each is used: a third of the memory.
    options.AddConfigEntry("optimization.disable_specified_optimizers", "ConstantFolding");
    options.SetGraphOptimizationLevel(GraphOptimizationLevel::ORT_ENABLE_ALL);
    _session = std::make_unique<Ort::Session>(*_env, path.fileSystemRepresentation, options);
  } catch (const std::exception &e) {
    if (error) *error = LBError(e.what());
    return nil;
  }
  return self;
}

- (nullable NSData *)samplesForTokens:(NSArray<NSNumber *> *)tokens style:(NSData *)style error:(NSError **)error {
  try {
    // The model expects a 0 at each end.
    std::vector<int64_t> ids(1, 0);
    for (NSNumber *token in tokens) {
      ids.push_back(token.longLongValue);
    }
    ids.push_back(0);
    std::vector<float> styleValues(256);
    if (style.length != styleValues.size() * sizeof(float)) {
      if (error) *error = LBError("bad style");
      return nil;
    }
    [style getBytes:styleValues.data() length:style.length];
    std::array<float, 1> speed = {1.0f};

    std::array<int64_t, 2> idsShape = {1, (int64_t)ids.size()};
    std::array<int64_t, 2> styleShape = {1, 256};
    std::array<int64_t, 1> speedShape = {1};
    auto memory = Ort::MemoryInfo::CreateCpu(OrtArenaAllocator, OrtMemTypeDefault);
    std::array<Ort::Value, 3> inputs = {
        Ort::Value::CreateTensor<int64_t>(memory, ids.data(), ids.size(), idsShape.data(), idsShape.size()),
        Ort::Value::CreateTensor<float>(memory, styleValues.data(), styleValues.size(), styleShape.data(), styleShape.size()),
        Ort::Value::CreateTensor<float>(memory, speed.data(), speed.size(), speedShape.data(), speedShape.size()),
    };
    const char *inputNames[] = {"input_ids", "style", "speed"};
    const char *outputNames[] = {"waveform"};
    auto outputs = _session->Run(Ort::RunOptions{nullptr}, inputNames, inputs.data(), inputs.size(), outputNames, 1);
    size_t count = outputs[0].GetTensorTypeAndShapeInfo().GetElementCount();
    return [NSData dataWithBytes:outputs[0].GetTensorData<float>() length:count * sizeof(float)];
  } catch (const std::exception &e) {
    if (error) *error = LBError(e.what());
    return nil;
  }
}

@end
