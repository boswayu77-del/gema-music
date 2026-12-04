import 'package:flutter/material.dart';
import '../theme/gema_theme.dart';

/// Loading screen saat aplikasi pertama kali dibuka: logo muncul halus,
/// cahaya berdenyut, dan bar progres tipis ala Apple Music.
class GemaSplashScreen extends StatefulWidget {
  const GemaSplashScreen({super.key});

  @override
  State<GemaSplashScreen> createState() => _GemaSplashScreenState();
}

class _GemaSplashScreenState extends State<GemaSplashScreen>
    with TickerProviderStateMixin {
  late final AnimationController _intro = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1500),
  )..forward();

  late final AnimationController _pulse = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1800),
  )..repeat(reverse: true);

  late final AnimationController _bar = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1900),
  )..forward();

  @override
  void dispose() {
    _intro.dispose();
    _pulse.dispose();
    _bar.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    final logo = (size.shortestSide * 0.26).clamp(84.0, 140.0);

    final logoAnim = CurvedAnimation(
      parent: _intro,
      curve: const Interval(0.0, 0.62, curve: Curves.easeOutBack),
    );
    final fadeAnim = CurvedAnimation(
      parent: _intro,
      curve: const Interval(0.0, 0.5, curve: Curves.easeOut),
    );
    final textAnim = CurvedAnimation(
      parent: _intro,
      curve: const Interval(0.45, 1.0, curve: Curves.easeOutCubic),
    );

    return Scaffold(
      backgroundColor: GemaColors.bg,
      body: Stack(
        fit: StackFit.expand,
        children: [
          // Cahaya merah lembut berdenyut di belakang logo
          AnimatedBuilder(
            animation: _pulse,
            builder: (context, _) {
              final t = Curves.easeInOut.transform(_pulse.value);
              return Center(
                child: Container(
                  width: logo * (3.0 + 0.5 * t),
                  height: logo * (3.0 + 0.5 * t),
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: RadialGradient(
                      colors: [
                        gemaAlpha(
                          GemaColors.accent,
                          GemaColors.isDark ? 0.30 + 0.08 * t : 0.20 + 0.06 * t,
                        ),
                        gemaAlpha(GemaColors.accent, 0.0),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
          Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                FadeTransition(
                  opacity: fadeAnim,
                  child: ScaleTransition(
                    scale: Tween<double>(begin: 0.55, end: 1.0).animate(logoAnim),
                    child: Container(
                      width: logo,
                      height: logo,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(logo * 0.26),
                        gradient: const LinearGradient(
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                          colors: [Color(0xFFFF4D63), GemaColors.accent, Color(0xFFB0102A)],
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: gemaAlpha(GemaColors.accent, 0.45),
                            blurRadius: 34,
                            offset: const Offset(0, 14),
                          ),
                        ],
                        border: Border.all(
                          color: gemaAlpha(Colors.white, 0.35),
                          width: 1.2,
                        ),
                      ),
                      child: Icon(
                        Icons.music_note_rounded,
                        color: Colors.white,
                        size: logo * 0.54,
                      ),
                    ),
                  ),
                ),
                SizedBox(height: logo * 0.30),
                FadeTransition(
                  opacity: textAnim,
                  child: SlideTransition(
                    position: Tween<Offset>(
                      begin: const Offset(0, 0.4),
                      end: Offset.zero,
                    ).animate(textAnim),
                    child: Column(
                      children: [
                        Text(
                          'GemaMusic',
                          style: TextStyle(
                            fontSize: (logo * 0.30).clamp(26.0, 40.0),
                            fontWeight: FontWeight.w800,
                            letterSpacing: -0.9,
                            color: GemaColors.fg,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          'Musik tanpa batas',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w500,
                            color: GemaColors.fgAt(0.5),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: SafeArea(
              child: Padding(
                padding: const EdgeInsets.only(bottom: 38),
                child: Center(
                  child: FadeTransition(
                    opacity: textAnim,
                    child: SizedBox(
                      width: 120,
                      height: 3,
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(3),
                        child: AnimatedBuilder(
                          animation: _bar,
                          builder: (context, _) => LinearProgressIndicator(
                            value: Curves.easeInOutCubic.transform(_bar.value),
                            backgroundColor: GemaColors.fgAt(0.12),
                            valueColor: const AlwaysStoppedAnimation<Color>(
                              GemaColors.accent,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
