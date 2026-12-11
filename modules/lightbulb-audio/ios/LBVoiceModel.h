#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

// Runs the Kokoro voice model: phoneme ids in, 24 kHz mono float samples out.
@interface LBVoiceModel : NSObject

- (nullable instancetype)initWithPath:(NSString *)path error:(NSError **)error;

- (nullable NSData *)samplesForTokens:(NSArray<NSNumber *> *)tokens
                                style:(NSData *)style
                                error:(NSError **)error;

@end

NS_ASSUME_NONNULL_END
