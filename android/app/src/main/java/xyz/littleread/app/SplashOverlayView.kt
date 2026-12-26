package xyz.littleread.app

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.SystemClock
import android.util.TypedValue
import android.view.Gravity
import android.view.ViewGroup
import android.view.animation.LinearInterpolator
import android.view.animation.PathInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.PI
import kotlin.math.sin

class SplashOverlayView(
    context: Context,
    initialDark: Boolean,
) : FrameLayout(context) {

    private var isDarkTheme: Boolean = initialDark
    private val createdAtMs: Long = SystemClock.elapsedRealtime()
    private var dismissed = false
    private var dismissScheduled = false
    private var bottomInsetPx = 0
    private var phase = 0f
    private var loopAnimator: ValueAnimator? = null

    private val easeOutCubic = PathInterpolator(0.22f, 1f, 0.36f, 1f)
    private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = dp(1.5f)
    }
    private val barPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }

    private val contentRow: LinearLayout
    private val logoView: ImageView
    private val titleView: TextView
    private val badgeView: TextView
    private val taglineView: TextView
    private val statusView: TextView

    private val delayedStatusRunnable = Runnable {
        if (!dismissed) {
            statusView.animate().alpha(1f).setDuration(300L).setInterpolator(easeOutCubic).start()
        }
    }

    init {
        setWillNotDraw(false)
        isClickable = true
        isFocusable = true

        contentRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        logoView = ImageView(context).apply {
            setImageResource(R.drawable.ic_splash_logo)
            scaleType = ImageView.ScaleType.FIT_CENTER
        }
        contentRow.addView(logoView, LinearLayout.LayoutParams(dpInt(96f), dpInt(96f)).apply { marginEnd = dpInt(18f) })

        val textCol = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
        val titleRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        titleView = TextView(context).apply {
            text = "趣听绘本"
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 28f)
            typeface = Typeface.create("sans-serif", Typeface.BOLD)
        }
        titleRow.addView(titleView)

        badgeView = TextView(context).apply {
            text = "LittleRead"
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setPadding(dpInt(9f), dpInt(3f), dpInt(9f), dpInt(3f))
        }
        titleRow.addView(badgeView, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { marginStart = dpInt(10f) })
        textCol.addView(titleRow)

        taglineView = TextView(context).apply {
            text = "学龄前英语启蒙 · 绘本点读与双音轨跟读"
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
        }
        textCol.addView(taglineView, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dpInt(6f) })
        contentRow.addView(textCol)

        addView(contentRow, LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER))

        statusView = TextView(context).apply {
            text = "正在进入绘本馆..."
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            alpha = 0f
        }
        addView(statusView, LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply {
            bottomMargin = dpInt(34f)
        })

        applyTheme(initialDark)
        startLoop()
        postDelayed(delayedStatusRunnable, 750L)
    }

    fun applyTheme(isDark: Boolean) {
        isDarkTheme = isDark
        setBackgroundColor(if (isDark) Color.parseColor("#12151C") else Color.parseColor("#FAF8F4"))
        titleView.setTextColor(if (isDark) Color.parseColor("#F1F4F9") else Color.parseColor("#1E232C"))
        taglineView.setTextColor(if (isDark) Color.parseColor("#A7B1C2") else Color.parseColor("#5C6573"))
        statusView.setTextColor(if (isDark) Color.parseColor("#A7B1C2") else Color.parseColor("#8891A0"))
        badgeView.setTextColor(Color.WHITE)
        badgeView.background = GradientDrawable().apply {
            cornerRadius = dp(99f)
            setColor(if (isDark) Color.parseColor("#F48446") else Color.parseColor("#E56A2C"))
        }
        invalidate()
    }

    fun updateBottomInset(insetPx: Int) {
        bottomInsetPx = insetPx
        val lp = statusView.layoutParams as? LayoutParams ?: return
        lp.bottomMargin = dpInt(34f) + insetPx
        statusView.layoutParams = lp
    }

    private fun startLoop() {
        loopAnimator?.cancel()
        loopAnimator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 2400L
            repeatCount = ValueAnimator.INFINITE
            interpolator = LinearInterpolator()
            addUpdateListener {
                phase = it.animatedValue as Float
                invalidate()
            }
            start()
        }
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val cx = width * 0.5f
        val cy = height * 0.5f
        val baseAccent = if (isDarkTheme) Color.parseColor("#FF9454") else Color.parseColor("#FF7A2F")
        for (i in 0..2) {
            val p = (phase + i / 3f) % 1f
            ringPaint.color = baseAccent
            ringPaint.alpha = ((1f - p) * 42f).toInt().coerceIn(0, 255)
            canvas.drawCircle(cx, cy, dp(52f) + p * dp(120f), ringPaint)
        }
        val barBaseY = height - dp(18f) - bottomInsetPx
        barPaint.color = if (isDarkTheme) Color.parseColor("#F48446") else Color.parseColor("#E56A2C")
        barPaint.alpha = 190
        val count = 5
        val gap = dp(7f)
        val w = dp(4f)
        val startX = cx - ((count - 1) * gap) * 0.5f
        for (i in 0 until count) {
            val h = dp(5f) + ((sin((phase * 2.0 * PI) + i * 0.85) + 1.0) * 0.5).toFloat() * dp(10f)
            val x = startX + i * gap
            canvas.drawRoundRect(x - w * 0.5f, barBaseY - h, x + w * 0.5f, barBaseY, w, w, barPaint)
        }
    }

    fun dismiss(immediate: Boolean, onDone: () -> Unit) {
        if (dismissed || dismissScheduled) return
        dismissScheduled = true
        removeCallbacks(delayedStatusRunnable)
        val elapsed = SystemClock.elapsedRealtime() - createdAtMs
        val delay = if (immediate) 0L else (520L - elapsed).coerceAtLeast(0L)
        postDelayed({
            if (dismissed) return@postDelayed
            dismissed = true
            val dur = if (immediate) 160L else 320L
            contentRow.animate().scaleX(1.045f).scaleY(1.045f).setDuration(dur).setInterpolator(easeOutCubic).start()
            animate().alpha(0f).setDuration(dur).setInterpolator(easeOutCubic)
                .setListener(object : AnimatorListenerAdapter() {
                    override fun onAnimationEnd(animation: Animator) {
                        stopAnimations()
                        (parent as? ViewGroup)?.removeView(this@SplashOverlayView)
                        onDone()
                    }
                }).start()
        }, delay)
    }

    private fun stopAnimations() {
        removeCallbacks(delayedStatusRunnable)
        loopAnimator?.cancel()
        loopAnimator = null
    }

    override fun onDetachedFromWindow() {
        stopAnimations()
        super.onDetachedFromWindow()
    }

    private fun dp(v: Float): Float = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, resources.displayMetrics)
    private fun dpInt(v: Float): Int = dp(v).toInt()
}
