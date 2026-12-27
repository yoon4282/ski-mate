package io.github.yoon4282.skimate;

import android.content.Context;
import android.view.View;
import android.webkit.WebView;

/**
 * 화면이 꺼지거나 다른 앱으로 가도 페이지가 계속 '보이는 상태'라고 알려,
 * 위치 전송에 쓰는 타이머가 느려지거나 멈추지 않게 한다.
 */
public class BackgroundWebView extends WebView {
    public BackgroundWebView(Context context) {
        super(context);
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        super.onWindowVisibilityChanged(View.VISIBLE);
    }
}
