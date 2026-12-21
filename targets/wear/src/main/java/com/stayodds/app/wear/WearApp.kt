package com.stayodds.app.wear

import android.app.Application

/** Gives tiles, complications and screens one place to read the watch's words from (Words.kt `t`). */
class WearApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Tx.ctx = this
        FlightOngoing.excludePhoneCopy(this)
        FlightOngoing.update(this)
    }
}
