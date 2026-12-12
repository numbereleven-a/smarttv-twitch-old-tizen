//Variable initialization
var PlayVod_quality = 'Auto';
var PlayVod_qualityPlaying = PlayVod_quality;

var PlayVod_state = 0;

var PlayVod_streamInfoTimerId = null;
var PlayVod_tokenResponse = 0;
var PlayVod_playlistResponse = 0;
var PlayVod_playingTry = 0;

var PlayVod_playingUrl = '';
var PlayVod_qualities = [];
var PlayVod_qualitiesVodId = null;
var PlayVod_qualityIndex = 0;

var PlayVod_loadingDataTry = 0;
var PlayVod_loadingDataTryMax = 5;
var PlayVod_isOn = false;
var PlayVod_Buffer = 2000;

var PlayVod_loadingInfoDataTry = 0;
var PlayVod_loadingInfoDataTryMax = 5;
var PlayVod_loadingInfoDataTimeout = 10000;

var PlayVod_PlayerTime = 0;
var PlayVod_streamCheckId = null;
var PlayVod_PlayerCheckCount = 0;
var PlayVod_PlayerCheckQualityChanged = false;
var PlayVod_PlayerCheckCounter = 0;
var PlayVod_PlayerCheckRun = false;

var Play_jumping = false;
var PlayVod_SizeClearID;
var PlayVod_updateStreamInfId;
var PlayVod_addToJump = 0;
var PlayVod_IsJumping = false;
var PlayVod_jumpCount = 0;
var PlayVod_loadingDataTimeout = 2000;
var PlayVod_qualitiesFound = false;
var PlayVod_currentTime = 0;
var PlayVod_VodIds = {};
var PlayVod_VodPositions = 0;
var PlayVod_PanelY = 0;
var PlayVod_ProgressBaroffset = 0;
var PlayVod_StepsCount = 0;
var PlayVod_TimeToJump = 0;
var PlayVod_replay = false;
var PlayVod_jumpTimers = [0, 10, 30, 60, 120, 300, 600, 900, 1200, 1800];

var PlayVod_SaveOffsetId;
var PlayVod_WasSubChekd = false;

var PlayVod_bufferingcomplete = false;
var PlayVod_useHls = false;
var PlayVod_hlsListenerBound = false;
var PlayVod_switchingToHls = false;
var PlayVod_hlsSeekApplied = false;
//Variable initialization end

function PlayVod_Start() {
    var replay = PlayVod_replay && !!PlayVod_qualities.length && !!Main_values.ChannelVod_vodId && PlayVod_qualitiesVodId === Main_values.ChannelVod_vodId;
    if (PlayVod_qualitiesVodId !== Main_values.ChannelVod_vodId) {
        PlayVod_qualities = [];
        PlayVod_qualitiesVodId = null;
        PlayVod_playingUrl = '';
    }
    document.getElementById('vod_start_button').style.display = 'inline-block';
    Main_textContent('vod_start_button_text', STR_VOD_FROM_START);
    document.getElementById('reload_button').style.display = 'none';
    document.getElementById('to_live_button').style.display = 'none';
    Main_textContent('stream_live_delay', '');
    Play_InvalidateSession();
    PlayVod_replay = replay;
    Play_showBufferDialog();
    Play_HideEndDialog();
    // Honor device MSE support and the player toggle: on devices without MSE
    // (or when the user forced the native player) start VODs on the native
    // avplay instead of the HLS <video> player.
    PlayVod_useHls = Play_UseHlsForLive();
    PlayVod_hlsListenerBound = false;
    PlayVod_switchingToHls = false;
    PlayVod_hlsSeekApplied = false;
    PlayVod_currentTime = 0;
    Main_textContent('stream_live_time', '');
    Main_textContent('stream_watching_time', '');
    Main_textContent('progress_bar_current_time', Play_timeS(0));
    Chat_title = STR_PAST_BROA + '.';
    Main_innerHTML('pause_button', '<div ><i class="pause_button3d icon-pause"></i> </div>');
    Main_HideElement('progress_pause_holder');
    Main_ShowElement('progress_bar_div');

    //past broadcast
    document.getElementById('controls_' + Play_controlsOpenVod).style.display = 'none';
    //Chat delay
    document.getElementById('controls_' + Play_controlsChatDelay).style.display = 'none';

    document.getElementById('controls_' + Play_controlsLowLatency).style.display = 'none';

    document.getElementById('controls_' + Play_controlsChatSend).style.display = 'none';


    Play_CurrentSpeed = 3;
    Play_IconsResetFocus();

    PlayVod_StepsCount = 0;
    Play_DefaultjumpTimers = PlayVod_jumpTimers;
    PlayVod_jumpSteps(Play_DefaultjumpTimers[1]);
    PlayVod_state = Play_STATE_LOADING_TOKEN;
    PlayClip_HasVOD = true;
    UserLiveFeed_PreventHide = false;
    ChannelVod_vodOffset = 0;
    Main_values.Play_isHost = false;
    PlayClip_HideShowNext(0, 0);
    PlayClip_HideShowNext(1, 0);
    PlayVod_isOn = true;

    if (Main_values.vodOffset) {
        // this is a vod coming from a clip or from restore playback
        PlayVod_PrepareLoad();
    } else {
        PlayVod_updateStreamerInfoValues();
        Main_innerHTML('stream_info_title', ChannelVod_title);
        Main_textContent('stream_info_game', ChannelVod_game);
        Main_innerHTML('stream_live_time', ChannelVod_createdAt + ',' + STR_SPACE + ChannelVod_views);
        Main_textContent('stream_live_viewers', '');
        Main_textContent('stream_watching_time', '');

        Main_replaceClassEmoji('stream_info_title');
    }

    PlayVod_SetStart();

    if (!PlayVod_replay && PlayVod_VodIds['#' + Main_values.ChannelVod_vodId] && !Main_values.vodOffset) {
        Play_HideBufferDialog();
        Play_showVodDialog();
    } else {
        PlayVod_PosStart();
    }

    if (!Main_values.Play_gameSelected_id && Main_values.Play_gameSelected) {
        PlayClip_UpdateGameInfo();
    }
}

function PlayVod_SetStart() {
    PlayVod_updateStreamLogo();
    PlayVod_get_vod_extra_info();
    Play_UpdateVideoStatus();
}

function PlayVod_PosStart() {
    window.setTimeout(function () {
        Main_ShowElement('controls_holder');
        Main_ShowElement('progress_pause_holder');
    }, 1000);
    Main_textContent('progress_bar_duration', Play_timeS(ChannelVod_DurationSeconds));

    Main_values.Play_WasPlaying = 2;
    Main_SaveValues();

    window.clearInterval(PlayVod_SaveOffsetId);
    PlayVod_SaveOffsetId = window.setInterval(PlayVod_SaveOffset, 60000);
    //View bot is blocking it
    //new Image().src = Play_IncrementView;

    PlayVod_PlayerCheckCounter = 0;
    PlayVod_PlayerCheckCount = 0;
    window.clearInterval(PlayVod_streamCheckId);
    PlayVod_PlayerCheckRun = false;
    Play_PlayerPanelOffset = -13;
    PlayVod_qualitiesFound = false;
    Play_IsWarning = false;
    PlayVod_jumpCount = 0;
    PlayVod_IsJumping = false;
    PlayVod_tokenResponse = 0;
    PlayVod_playlistResponse = 0;
    PlayVod_playingTry = 0;
    document.addEventListener('visibilitychange', PlayVod_Resume, false);
    Play_jumping = false;

    PlayVod_WasSubChekd = false;

    if (!PlayVod_replay) PlayVod_loadData();
    else {
        PlayVod_state = Play_STATE_PLAYING;
        PlayVod_qualityChanged();
    }

    Play_EndSet(2);
    document.body.removeEventListener('keyup', Main_handleKeyUp);

    Play_controls[Play_controlsChanelCont].setLable(Main_values.Main_selectedChannelDisplayname);
}

function PlayVod_PrepareLoad() {
    PlayVod_loadingInfoDataTry = 0;
    PlayVod_loadingInfoDataTryMax = 5;
    PlayVod_loadingInfoDataTimeout = 10000;
}

function PlayVod_updateStreamLogo() {
    var theUrl = Main_helix_api + 'users?id=' + Main_values.Main_selectedChannel_id;

    BasexmlHttpGet(theUrl, PlayVod_loadingInfoDataTimeout, 2, null, PlayVod_updateStreamLogoValues, noop_fun, false, null, true);
}

function PlayVod_updateStreamLogoValues(responseText) {
    var response = JSON.parse(responseText);

    if (response.data && response.data.length) {
        //TODO update this with a API that provides logo and is partner
        var objData = response.data[0];

        Main_values.Main_selectedChannelPartner = objData.broadcaster_type === 'partner';
        Play_LoadLogo(Main_getElementById('stream_info_icon'), objData.profile_image_url);
    }

    PlayVod_updateVodInfo();
}

var previewUrl = '{"query":"{video(id:\\"%x\\"){game{displayName, id},seekPreviewsURL}}"}';

function PlayVod_get_vod_extra_info() {
    var xmlHttp = new XMLHttpRequest();

    xmlHttp.open('POST', PlayClip_BaseClipUrl, true);
    xmlHttp.timeout = PlayClip_loadingDataTimeout;
    xmlHttp.setRequestHeader(Main_clientIdHeader, Main_Headers_Backup[0][1]);
    xmlHttp.setRequestHeader('Content-Type', 'application/json');

    xmlHttp.ontimeout = function () {};

    xmlHttp.onreadystatechange = function () {
        if (xmlHttp.readyState === 4) {
            if (xmlHttp.status === 200) {
                PlayVod_get_vod_extra_infoResult(xmlHttp.responseText);
            }
        }
    };

    xmlHttp.send(previewUrl.replace('%x', Main_values.ChannelVod_vodId));
}

function PlayVod_get_vod_extra_infoResult(responseText) {
    if (PlayVod_isOn) {
        var obj = JSON.parse(responseText);

        if (obj.data && obj.data.video) {
            if (obj.data.video.game) {
                PlayVod_UpdateGameInfoLabels(obj.data.video.game.id, obj.data.video.game.displayName);
            }
        }
    }
}

function PlayVod_UpdateGameInfoLabels(gameId, gameName) {
    Main_values.Play_gameSelected_id = gameId;

    ChannelVod_game = gameName;
    Main_values.Play_gameSelected = gameName;
    if (gameName) {
        Play_controls[Play_controlsGameCont].setLable(gameName);
        Main_innerHTML('stream_info_game', STR_PLAYING + gameName);
    }
}

function PlayVod_updateStreamerInfoValues() {
    Play_LoadLogo(document.getElementById('stream_info_icon'), Main_values.Main_selectedChannelLogo);
    Play_partnerIcon(
        Main_values.Main_selectedChannelDisplayname,
        Main_values.Main_selectedChannelPartner,
        false,
        ' [' + ChannelVod_language.toUpperCase() + ']'
    );

    //The chat init will happens after user click on vod dialog
    if (!PlayVod_VodIds['#' + Main_values.ChannelVod_vodId]) Chat_Init();

    if (AddUser_UserIsSet()) {
        AddCode_Channel_id = Main_values.Main_selectedChannel_id;
        AddCode_PlayRequest = true;
        AddCode_CheckFollow();
    } else Play_hideFollow();
}

function PlayVod_updateVodInfo() {
    // https://dev.twitch.tv/docs/api/reference#get-videos
    var theUrl = Main_helix_api + 'videos?id=' + Main_values.ChannelVod_vodId;
    var session = Play_sessionId, vodId = Main_values.ChannelVod_vodId;
    BasexmlHttpGet(theUrl, PlayVod_loadingInfoDataTimeout, 2, null, function (response) {
        if (session === Play_sessionId && PlayVod_isOn && vodId === Main_values.ChannelVod_vodId) PlayVod_updateVodInfoPannel(response);
    }, function () {
        if (session === Play_sessionId && PlayVod_isOn && vodId === Main_values.ChannelVod_vodId) PlayVod_updateVodInfoError();
    }, false, null, true);
}

function PlayVod_updateVodInfoError() {
    PlayVod_loadingInfoDataTry++;
    if (PlayVod_loadingInfoDataTry < PlayVod_loadingInfoDataTryMax) {
        PlayVod_loadingInfoDataTimeout += 2000;
        PlayVod_updateVodInfo();
    }
}

function PlayVod_updateVodInfoPannel(response) {
    response = JSON.parse(response);

    if (response.data && response.data.length) {
        response = response.data[0];

        ChannelVod_title = twemoji.parse(response.title, false, true);

        //TODO add a warning about muted segments
        //if (response.muted_segments) console.log(response.muted_segments);

        //Main_values.Main_selectedChannelPartner = response.channel.partner;
        Play_partnerIcon(
            Main_values.Main_selectedChannelDisplayname,
            Main_values.Main_selectedChannelPartner,
            false,
            '[' + response.language.toUpperCase() + ']'
        );

        Main_innerHTML('stream_info_title', ChannelVod_title);
        //Main_innerHTML('stream_info_game', response.game !== '' && response.game !== null ? STR_STARTED + STR_PLAYING + response.game : '');

        Main_innerHTML(
            'stream_live_time',
            STR_STREAM_ON + Main_videoCreatedAt(response.created_at) + ',' + STR_SPACE + Main_addCommas(response.view_count) + STR_VIEWS
        );
        Main_textContent('stream_live_viewers', '');
        Main_textContent('stream_watching_time', '');

        ChannelVod_DurationSeconds = Play_timeHMS(response.duration);
        Main_textContent('progress_bar_duration', Play_timeS(ChannelVod_DurationSeconds));

        PlayVod_ProgresBarrUpdate(PlayVod_currentTime / 1000, ChannelVod_DurationSeconds, true);

        Main_values.Main_selectedChannelDisplayname = response.user_name;
        //Main_textContent("stream_info_name", Main_values.Main_selectedChannelDisplayname);

        //Main_values.Main_selectedChannelLogo = response.channel.logo;
        //Play_LoadLogo(document.getElementById('stream_info_icon'), Main_values.Main_selectedChannelLogo);

        Main_values.Main_selectedChannel_id = response.user_id;
        Main_values.Main_selectedChannel = response.user_login;
    }

    if (AddUser_UserIsSet()) {
        AddCode_PlayRequest = true;
        AddCode_Channel_id = Main_values.Main_selectedChannel_id;
        AddCode_CheckFollow();
    } else Play_hideFollow();

    //View bot is blocking it
    //new Image().src = response.increment_view_count_url;

    Play_EndSet(2);
}

function PlayVod_Resume() {
    if (document.hidden) {
        if (Play_isEndDialogVisible()) {
            Play_CleanHideExit();
            Play_hideChat();
            PlayVod_shutdownStream();
        } else {
            PlayVod_SaveOffset();
            PlayVod_SaveVodIds();
            Chat_Pause();
            Play_offPlayer();
            if (Main_IsNotBrowser && !Main_values.vodOffset) Main_values.vodOffset = Math.floor(PlayVod_currentTime / 1000);
            Play_ClearPlayer();
            UserLiveFeed_Hide(true);
            window.clearInterval(PlayVod_streamCheckId);
            window.clearInterval(PlayVod_SaveOffsetId);
        }
    } else {
        PlayVod_isOn = true;
        Play_clearPause();
        if (PlayVod_isOn) {
            Play_showBufferDialog();
            Play_ResumeAfterOnlineCounter = 0;

            window.clearInterval(Play_ResumeAfterOnlineId);
            if (navigator.onLine) PlayVod_ResumeAfterOnline();
            else Play_ResumeAfterOnlineId = window.setInterval(PlayVod_ResumeAfterOnline, 100);

            Play_EndSet(2);
            window.clearInterval(PlayVod_SaveOffsetId);
            PlayVod_SaveOffsetId = window.setInterval(PlayVod_SaveOffset, 60000);
        }
    }
}

function PlayVod_ResumeAfterOnline() {
    if (navigator.onLine || Play_ResumeAfterOnlineCounter > 200) {
        window.clearInterval(Play_ResumeAfterOnlineId);
        PlayVod_state = Play_STATE_LOADING_TOKEN;
        PlayVod_loadData();
    }
    Play_ResumeAfterOnlineCounter++;
}

function PlayVod_SaveOffset() {
    //Prevent setting it to 0 before it was used
    if (!Main_values.vodOffset) {
        Main_values.vodOffset = parseInt(PlayVod_currentTime / 1000);
        Main_SaveValues();
        Main_values.vodOffset = 0;
        console.log('Main_values.vodOffset ', Main_values.vodOffset);
    }
}

function PlayVod_loadData() {
    PlayVod_loadingDataTry = 0;
    PlayVod_loadingDataTimeout = 2000;
    PlayVod_loadDataRequest();
}

var PlayVod_hlsBaseURL = 'https://usher.ttvnw.net/vod/';

function PlayVod_loadDataRequest() {
    var session = Play_sessionId;
    var vodId = Main_values.ChannelVod_vodId;
    var operation = PlayVod_state;
    var theUrl,
        state = PlayVod_state === Play_STATE_LOADING_TOKEN;

    var xmlHttp = new XMLHttpRequest();
    Play_requests.push(xmlHttp);

    try {
        if (state) {
            xmlHttp.open('POST', 'https://gql.twitch.tv/gql', true);
        } else {
            if (!PlayVod_tokenResponse || !PlayVod_tokenResponse.hasOwnProperty('value') || !PlayVod_tokenResponse.hasOwnProperty('signature')) {
                Play_410ERROR = true;
                console.log('Play_410ERROR ' + Play_410ERROR);
                PlayVod_loadDataError();
                return;
            }

            theUrl =
                PlayVod_hlsBaseURL +
                Main_values.ChannelVod_vodId +
                '.m3u8?&nauth=' +
                encodeURIComponent(PlayVod_tokenResponse.value) +
                '&nauthsig=' +
                PlayVod_tokenResponse.signature +
                '&playlist_include_framerate=true&reassignments_supported=true&allow_source=true' +
                (Main_vp9supported ? '&preferred_codecs=vp09' : '') +
                '&p=' +
                Main_RandomInt();

            xmlHttp.open('GET', theUrl, true);
        }

        xmlHttp.timeout = Play_loadingDataTimeout;
        if (Play_Headers && Play_Headers.length) {
            var len = Play_Headers.length;

            for (var i = 0; i < len; i++) xmlHttp.setRequestHeader(Play_Headers[i][0], Play_Headers[i][1]);
        }

        xmlHttp.ontimeout = function () {};

        xmlHttp.onreadystatechange = function () {
            if (session !== Play_sessionId || vodId !== Main_values.ChannelVod_vodId || operation !== PlayVod_state || !PlayVod_isOn) return;
            if (xmlHttp.readyState === 4) {
                var requestIndex = Play_requests.indexOf(xmlHttp);
                if (requestIndex !== -1) Play_requests.splice(requestIndex, 1);
                if (xmlHttp.status === 200) {
                    PlayVod_loadDataSuccess(xmlHttp.responseText);
                    //Play_410ERROR = false;
                } else {
                    PlayVod_loadDataLog(xmlHttp);

                    if (xmlHttp.status === 410) {
                        Play_410ERROR = true;
                        console.log('Play_410ERROR ' + Play_410ERROR);
                    } else if (
                        !Settings_Obj_default('force_http_override') &&
                        xmlHttp.status === 0 &&
                        Main_startsWith(PlayVod_hlsBaseURL, 'https:')
                    ) {
                        //https issue
                        //some devices are triggered with a status 0 when trying to get the playlist URL related to cors
                        //change to http to see if it fixes

                        //problem is that some devices will not allow http connection they demand https

                        PlayVod_hlsBaseURL = PlayVod_hlsBaseURL.replace('https:', 'http:');
                        PlayVod_loadDataRequest();
                        return;
                    }
                    PlayVod_loadDataError();
                }
            }
        };

        xmlHttp.send(state ? Play_vod_token.replace('%x', Main_values.ChannelVod_vodId) : null);
    } catch (e) {
        PlayVod_loadDataError();
        PlaybackDiagnostics('Playback operation failed');
    }
}

function PlayVod_loadDataLog(xmlHttp) {
    console.log('PlayVod_loadDataLog status', xmlHttp.status);
}

function PlayVod_loadDataError() {
    if (PlayVod_isOn) {
        var mjson;

        try {
            if (PlayVod_tokenResponse.value) mjson = JSON.parse(PlayVod_tokenResponse.value);

            if (mjson) {
                if (JSON.parse(PlayVod_tokenResponse.value).chansub.restricted_bitrates.length !== 0) {
                    PlayVod_loadDataCheckSub();
                    return;
                }
            }
        } catch (e) {
            PlaybackDiagnostics('Playback operation failed');
        }

        PlayVod_loadingDataTry++;
        if (PlayVod_loadingDataTry < PlayVod_loadingDataTryMax) {
            PlayVod_loadingDataTimeout += 250;
            PlayVod_loadDataRequest();
        } else {
            if (Main_IsNotBrowser) {
                Play_HideBufferDialog();
                Play_PlayEndStart(2, true);
            } else PlayVod_loadDataSuccessFake();
        }
    }
}

//Browsers crash trying to get the streams link
function PlayVod_loadDataSuccessFake() {
    PlayVod_qualities = tempQualities;
    PlayVod_qualitiesVodId = PlayVod_qualities.length ? Main_values.ChannelVod_vodId : null;

    PlayVod_state = Play_STATE_PLAYING;
    if (PlayVod_isOn) PlayVod_qualityChanged();
}

function PlayVod_loadDataSuccess(responseText) {
    if (PlayVod_state === Play_STATE_LOADING_TOKEN) {
        try {
            PlayVod_tokenResponse = JSON.parse(responseText).data.videoPlaybackAccessToken;
        } catch (e) {
            PlayVod_tokenResponse = null;
            PlaybackDiagnostics('Playback operation failed');
        }

        PlayVod_state = Play_STATE_LOADING_PLAYLIST;
        PlayVod_loadData();
    } else if (PlayVod_state === Play_STATE_LOADING_PLAYLIST) {
        PlayVod_playlistResponse = responseText;
        PlayVod_qualities = Play_extractQualities(PlayVod_playlistResponse);
        PlayVod_qualitiesVodId = PlayVod_qualities.length ? Main_values.ChannelVod_vodId : null;
        PlayVod_state = Play_STATE_PLAYING;
        if (PlayVod_isOn) PlayVod_qualityChanged();
    }
}

function PlayVod_loadDataCheckSub() {
    if (AddUser_UserIsSet() && AddUser_UsernameArray[0].access_token) {
        AddCode_Channel_id = Main_values.Main_selectedChannel_id;
        AddCode_CheckSub();
    } else {
        Play_HideBufferDialog();
        Play_showWarningDialog(STR_IS_SUB_ONLY + STR_IS_SUB_NOOAUTH);
        window.setTimeout(function () {
            if (PlayVod_isOn) PlayVod_shutdownStream();
        }, 4000);
    }
}

function PlayVod_NotSub() {
    Play_HideBufferDialog();
    Play_showWarningDialog(STR_IS_SUB_ONLY + STR_IS_SUB_NOT_SUB);
    window.setTimeout(function () {
        if (PlayVod_isOn) PlayVod_shutdownStream();
    }, 4000);
}

function PlayVod_isSub() {
    if (!PlayVod_WasSubChekd) {
        // Do one more try before failing, because the access_token may be expired on the first treys
        // the PlayVod_loadData can't check if is expired, but the AddCode_RequestCheckSub can
        // and will refresh the token if it fail, so just to be shore run the PlayVod_loadData one more time
        PlayVod_WasSubChekd = true;
        PlayVod_state = Play_STATE_LOADING_TOKEN;
        PlayVod_loadData();
    } else {
        Play_HideBufferDialog();
        Play_showWarningDialog(STR_IS_SUB_ONLY + STR_IS_SUB_IS_SUB + STR_410_FEATURING);
        window.setTimeout(function () {
            if (PlayVod_isOn) PlayVod_shutdownStream();
        }, 4000);
    }
}

function PlayVod_qualityChanged() {
    window.clearInterval(PlayVod_streamCheckId);
    if (!PlayVod_qualities.length) {
        PlayVod_replay = false;
        Play_HideBufferDialog();
        Play_PlayEndStart(2, true);
        Play_showWarningDialog('No H.264 stream at 1080p or below is available.');
        return;
    }
    PlayVod_qualityIndex = 0;
    PlayVod_playingUrl = PlayVod_qualities[0].url;

    for (var i = 0; i < PlayVod_getQualitiesCount(); i++) {
        if (PlayVod_qualities[i].id === PlayVod_quality) {
            PlayVod_qualityIndex = i;
            PlayVod_playingUrl = PlayVod_qualities[i].url;
            break;
        } else if (PlayVod_qualities[i].id.indexOf(PlayVod_quality) !== -1) {
            //make shore to set a value before break out
            PlayVod_qualityIndex = i;
            PlayVod_playingUrl = PlayVod_qualities[i].url;
        }
    }

    PlayVod_quality = PlayVod_qualities[PlayVod_qualityIndex].id;
    PlayVod_qualityPlaying = PlayVod_quality;

    PlayVod_SetHtmlQuality('stream_quality', true);
    Play_onPlayerCounter = 0;
    PlayVod_onPlayer();
    //Play_PannelEndStart(2);
}

var PlayVod_listener = {
    onbufferingstart: function () {
        Play_showBufferDialog();
        PlayVod_bufferingcomplete = false;
        PlayVod_PlayerCheckCount = 0;
        Play_PlayerCheckTimer = PlayVod_Buffer;
        PlayVod_PlayerCheckQualityChanged = true;
        console.log('onbufferingstart:', 'date: ' + new Date());
    },
    onbufferingcomplete: function () {
        Play_HideBufferDialog();
        PlayVod_bufferingcomplete = true;
        // reset the values after using
        PlayVod_SaveOffset();
        PlayVod_PlayerCheckCount = 0;
        Play_PlayerCheckTimer = PlayVod_Buffer;
        PlayVod_PlayerCheckQualityChanged = true;
        // reset the values after using
        Main_values.vodOffset = 0;
        console.log('onbufferingcomplete:', 'date: ' + new Date());
    },
    onbufferingprogress: function (percent) {
        if (percent < 5) PlayVod_PlayerCheckCount = 0;

        Play_PlayerCheckTimer = PlayVod_Buffer;
        PlayVod_PlayerCheckQualityChanged = true;
        //percent has a -2 offset and goes up to 98
        if (percent < 98) {
            Play_BufferPercentage = percent;
            if (!Play_BufferDialogVisible()) Play_showBufferDialog();
        } else {
            Play_BufferPercentage = 0;
            Play_HideBufferDialog();
            Play_bufferingcomplete = true;
            if (!Main_isReleased) console.log('onbufferingprogress > 98:', 'date: ' + new Date());
        }
    },
    oncurrentplaytime: function (currentTime) {
        if (PlayVod_currentTime !== currentTime) PlayVod_updateCurrentTime(currentTime);
    },
    onstreamcompleted: function () {
        if (PlayVod_useHls || PlayVod_switchingToHls) return;
        Play_PannelEndStart(2);
        console.log('onstreamcompleted:', 'date: ' + new Date());
    },
    onerror: function (eventType, seekOffset, seekOptions) {
        if (PlayVod_isOn) PlaybackDiagnostics.error('VOD Native', eventType);
        console.log('onerror:', 'date: ' + new Date() + ' eventType: ' + eventType);
        if (PlayVod_useHls || PlayVod_switchingToHls) return;
        PlayVod_UseHlsFallback(eventType, seekOffset, seekOptions);
    }
};

function PlayVod_BindHlsListeners(seekOptions) {
    if (!Play_avplay_hls_player || Play_avplay_hls_player.vodListenersBound) return;
    Play_avplay_hls_player.vodListenersBound = true;
    PlayVod_hlsSeekApplied = false;
    var video = Play_avplay_hls_player;
    var isReplay = PlayVod_replay;
    var seekTarget = isReplay ? 0 : Main_values.vodOffset;
    var commitJump = !!(seekOptions && seekOptions.commitJump);
    var fromStart = !!(seekOptions && seekOptions.fromStart);
    var clearHistory = isReplay || !!(seekOptions && seekOptions.clearHistory);
    PlayVod_replay = false;
    function finishReplay() {
        if (!clearHistory) return;
        clearHistory = false;
        PlayVod_ClearSavedPosition();
    }

    Play_avplay_hls_player.addEventListener('loadedmetadata', function () {
        if (video.playbackDisposed || Play_avplay_hls_player !== video || !PlayVod_isOn || !PlayVod_useHls) return;
        var duration = Math.floor(Play_avplay_hls_player.duration || 0);
        if (duration) {
            ChannelVod_DurationSeconds = duration;
            Main_textContent('progress_bar_duration', Play_timeS(ChannelVod_DurationSeconds));
        }
        if ((seekTarget || commitJump) && !PlayVod_hlsSeekApplied) {
            try {
                var target = Math.max(seekTarget, 0);
                if (commitJump) {
                    Main_values.vodOffset = 0;
                    PlayVod_SeekHls(target, fromStart);
                } else {
                    video.currentTime = target;
                    Main_values.vodOffset = 0;
                    PlayVod_currentTime = target * 1000;
                    PlayVod_ProgresBarrUpdate(target, ChannelVod_DurationSeconds, true);
                    Chat_offset = target;
                    if (PlayClip_HasVOD) Chat_Init();
                }
                PlayVod_hlsSeekApplied = true;
            } catch (e) {
                PlaybackDiagnostics('Playback operation failed');
            }
        }
    });

    video.addEventListener('seeked', function () {
        if (video.playbackDisposed || video.playbackFailed || video !== Play_avplay_hls_player || !PlayVod_isOn || !PlayVod_useHls) return;
        var jump = video.vodJump;
        if (!jump || video.seeking || video.error) return;
        video.vodJump = null;
        PlayVod_CommitJump(jump.position, jump.fromStart);
        PlayVod_ProgresBarrUpdate(jump.position, ChannelVod_DurationSeconds, true);
    });

    Play_avplay_hls_player.addEventListener('timeupdate', function () {
        if (video.playbackDisposed || Play_avplay_hls_player !== video || !PlayVod_isOn || !PlayVod_useHls) return;
        if (video.vodJump) return;
        var currentTime = Math.floor(Play_avplay_hls_player.currentTime * 1000);
        if (currentTime > 1000) PlayVod_switchingToHls = false;
        if (Play_avplay_hls_player.currentTime > 0) {
            Play_avplay_hls_player.style.visibility = 'visible';
            Play_HideBlackOverlay();
            finishReplay();
        }
        if (PlayVod_currentTime !== currentTime) PlayVod_updateCurrentTime(currentTime);
    });

    Play_avplay_hls_player.addEventListener('ended', function () {
        if (video.playbackDisposed || Play_avplay_hls_player !== video || !PlayVod_isOn || !PlayVod_useHls) return;
        if (PlayVod_switchingToHls || PlayVod_currentTime < 1000) return;
        Play_PannelEndStart(2);
    });

    Play_avplay_hls_player.addEventListener('error', function () {
        if (video.playbackDisposed || Play_avplay_hls_player !== video || !PlayVod_isOn || !PlayVod_useHls) return;
        PlaybackDiagnostics.error('VOD Video', 'mediaError_' + (this.error ? this.error.code : 'unknown'));
        console.log('PlayVod HLS onerror');
        Play_MediaFailure(video);
    });

    Play_avplay_hls_player.addEventListener('waiting', function () {
        if (video.playbackDisposed || Play_avplay_hls_player !== video || !PlayVod_isOn || !PlayVod_useHls) return;
        if (!Play_BufferDialogVisible()) Play_showBufferDialog();
    });

    Play_avplay_hls_player.addEventListener('playing', function () {
        if (video.playbackDisposed || Play_avplay_hls_player !== video || !PlayVod_isOn || !PlayVod_useHls) return;
        PlayVod_switchingToHls = false;
        Play_HideBlackOverlay();
        Play_HideBufferDialog();
        finishReplay();
    });
}

function PlayVod_UseHlsFallback(reason, seekOffset, seekOptions) {
    if (!PlayVod_isOn || PlayVod_useHls) return;
    // AVPlay can report the same seek failure through onerror before the seekTo callback.
    if (PlayVod_nativeSeek && PlayVod_nativeSeek.attempt === Play_nativeAttempt) {
        seekOffset = PlayVod_nativeSeek.position;
        seekOptions = {commitJump: true, fromStart: PlayVod_nativeSeek.fromStart};
        PlayVod_nativeSeek = null;
    }
    Play_nativeAttempt++;
    if (!Play_HlsSupported || Play_PlayerMode !== Play_PLAYER_AUTO) {
        Play_StopAndClose();
        Play_HideBufferDialog();
        Play_PannelEndStart(2, true);
        Play_showWarningDialog(Play_HlsSupported ? STR_NATIVE_FAILED : STR_FORMAT_NOT_SUPPORTED);
        return;
    }
    Main_values.vodOffset = typeof seekOffset === 'number' ? Math.max(seekOffset, 0) : (Main_values.vodOffset || PlayVod_currentTime / 1000);
    PlayVod_useHls = true;
    PlayVod_switchingToHls = true;
    Play_UpdatePlayerLabel();
    console.log('PlayVod fallback to HLS:', reason);
    try {
        Play_StopAndClose();
    } catch (e) {
        PlaybackDiagnostics('Playback operation failed');
    }
    Play_PlayHLSUrl(PlayVod_playingUrl);
    PlayVod_BindHlsListeners(seekOptions);
    if (Play_ChatEnable && !Play_isChatShown()) Play_showChat();
}

function PlayVod_onPlayer(playerSelected) {
    Play_showBufferDialog();

    console.log('PlayVod_onPlayer:', 'date: ' + new Date());

    if (PlayVod_useHls && Play_avplay_hls_player && Play_avplay_hls_player.vodListenersBound && !Play_avplay_hls_player.playbackDisposed && !PlayVod_replay) {
        Main_values.vodOffset = Play_avplay_hls_player.currentTime || Main_values.vodOffset;
    }
    if (Main_IsNotBrowser && Play_PlayerMode === Play_PLAYER_AUTO && !playerSelected) {
        Play_AutoSelectPlayer(PlayVod_playingUrl, true);
        return;
    }
    if (PlayVod_useHls) {
        Play_PlayHLSUrl(PlayVod_playingUrl);
        PlayVod_BindHlsListeners();
        return;
    }

    if (Main_IsNotBrowser) {
        Play_StopAndCloseAndPlay(PlayVod_playingUrl);
        var attempt = ++Play_nativeAttempt;
        var session = Play_sessionId;
        var isReplay = PlayVod_replay;

        var seekOffset = !isReplay ? Main_values.vodOffset : 0;
        if (seekOffset) {
            Chat_offset = seekOffset;
            Chat_Init();
        }
        PlayVod_replay = false;
        var replayFallback = isReplay ? {clearHistory: true} : undefined;

        var preparing = true;
        Play_RetryLater(function () {
            if (!preparing || attempt !== Play_nativeAttempt || !PlayVod_isOn || PlayVod_useHls) return;
            preparing = false;
            PlayVod_UseHlsFallback('prepare timeout', seekOffset, replayFallback);
        }, Play_NativePrepareTimeout * 1000);
        var prepare = function () {
            if (!preparing || attempt !== Play_nativeAttempt || session !== Play_sessionId || !PlayVod_isOn || PlayVod_useHls) return;
            try {
                Play_avplay.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', PlayVod_Buffer);
                Play_avplay.setBufferingParam('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_SECOND', PlayVod_Buffer);
                Play_SetFullScreen(Play_isFullScreen);
                var listener = {};
                Object.keys(PlayVod_listener).forEach(function (event) {
                    listener[event] = function (value) {
                        if (attempt !== Play_nativeAttempt || session !== Play_sessionId || !PlayVod_isOn || PlayVod_useHls) return;
                        PlayVod_listener[event](value, preparing ? seekOffset : undefined, preparing ? replayFallback : undefined);
                    };
                });
                Play_avplay.setListener(listener);

                Play_avplay.prepareAsync(
                    function () {
                        if (!preparing || attempt !== Play_nativeAttempt || session !== Play_sessionId || !PlayVod_isOn || PlayVod_useHls) return;
                        try {
                            var duration = Play_avplay.getDuration ? Play_avplay.getDuration() / 1000 : 0;
                            if (duration > 0) {
                                ChannelVod_DurationSeconds = duration;
                                Main_textContent('progress_bar_duration', Play_timeS(ChannelVod_DurationSeconds));
                            }
                        } catch (ignore) {}
                        if (ChannelVod_DurationSeconds > 0 && seekOffset > ChannelVod_DurationSeconds) {
                            seekOffset = 0;
                            Main_values.vodOffset = 0;
                            Chat_offset = 0;
                            Chat_Init();
                        }
                        var play = function () {
                            if (!preparing || attempt !== Play_nativeAttempt || session !== Play_sessionId || !PlayVod_isOn || PlayVod_useHls) return;
                            preparing = false;
                            //successCallback
                            console.log('Play_avplay.prepareAsync Vod OK:', 'date: ' + new Date());
                            try {
                                Play_avplay.play();
                            } catch (error) {
                                PlayVod_UseHlsFallback('play failed', seekOffset, replayFallback);
                                return;
                            }
                            if (attempt !== Play_nativeAttempt) return;
                            if (isReplay) PlayVod_ClearSavedPosition();
                            if (!ChannelVod_DurationSeconds && Play_avplay.getDuration) {
                                try {
                                    ChannelVod_DurationSeconds = Play_avplay.getDuration() / 1000;
                                    Main_textContent('progress_bar_duration', Play_timeS(ChannelVod_DurationSeconds));
                                } catch (ignore) {}
                            }
                            if (Play_ChatEnable && !Play_isChatShown()) Play_showChat();

                            PlayVod_PlayerCheckCount = 0;
                            Play_PlayerCheckTimer = 3 + PlayVod_Buffer * 2;
                            PlayVod_PlayerCheckQualityChanged = false;
                            window.clearInterval(PlayVod_streamCheckId);
                            PlayVod_streamCheckId = window.setInterval(PlayVod_PlayerCheck, Play_PlayerCheckInterval);
                        };
                        if (seekOffset) {
                            try {
                                Play_avplay.seekTo(seekOffset * 1000, play, function () {
                                    if (attempt !== Play_nativeAttempt || session !== Play_sessionId || !PlayVod_isOn || PlayVod_useHls) return;
                                    preparing = false;
                                    PlayVod_UseHlsFallback('seek failed', seekOffset, replayFallback);
                                });
                            } catch (error) {
                                preparing = false;
                                PlayVod_UseHlsFallback('seek failed', seekOffset, replayFallback);
                            }
                        } else play();
                    },
                    function () {
                        if (attempt !== Play_nativeAttempt || session !== Play_sessionId || !PlayVod_isOn || PlayVod_useHls) return;
                        preparing = false;
                        //errorCallback

                        console.log('Play_avplay.prepareAsync Vod NOK:', 'date: ' + new Date());
                        console.log('Play_avplay.prepareAsync Vod NOK:', 'counter: ' + Play_onPlayerCounter);

                        Play_onPlayerCounter++;
                        if (Play_onPlayerCounter < 2) {
                            //try twice to recover else lower the quality
                            Play_RetryLater(function () {
                                if (attempt === Play_nativeAttempt && PlayVod_isOn && !PlayVod_useHls) {
                                    PlayVod_replay = isReplay;
                                    PlayVod_onPlayer(true);
                                }
                            }, 750);
                        } else if (PlayVod_qualityIndex < PlayVod_getQualitiesCount() - 1) {
                            console.log('Play_avplay.prepareAsync Vod NOK DropOneQuality:', 'date: ' + new Date());
                            //some device will error out due to codec issue that affect only the main Source stream quality
                            PlayVod_replay = isReplay;
                            PlayVod_DropOneQuality();
                        } else {
                            console.log('Play_avplay.prepareAsync Vod fail too mutch exit:', 'date: ' + new Date());
                            PlayVod_UseHlsFallback('prepareAsync', seekOffset, replayFallback);
                        }
                    }
                );
            } catch (error) {
                preparing = false;
                PlayVod_UseHlsFallback('prepare failed', seekOffset, replayFallback);
            }
        };
        prepare();

    } else {
        PlayVod_replay = false;
        if (Play_ChatEnable && !Play_isChatShown()) Play_showChat();
    }
}

function PlayVod_PlayerCheck() {
    if (PlayVod_useHls) return;
    if (PlayVod_isOn && PlayVod_PlayerTime === PlayVod_currentTime && Play_isIdleOrPlaying()) {
        PlayVod_PlayerCheckCount++;
        if (PlayVod_PlayerCheckCount > Play_PlayerCheckTimer) {
            //Don't change the first time only retry, and don't change if in Auto mode
            if (
                PlayVod_PlayerCheckQualityChanged &&
                PlayVod_PlayerCheckRun &&
                PlayVod_qualityIndex < PlayVod_getQualitiesCount() - 1 &&
                PlayVod_quality.indexOf('Auto') === -1
            )
                PlayVod_qualityIndex++;
            else if (!PlayVod_PlayerCheckQualityChanged && PlayVod_PlayerCheckRun) PlayVod_PlayerCheckCounter++;

            if (!navigator.onLine) Play_EndStart(false, 2);
            else if (PlayVod_PlayerCheckCounter > 1) Play_CheckConnection(PlayVod_PlayerCheckCounter, 2, PlayVod_DropOneQuality);
            else {
                PlayVod_qualityDisplay();
                if (Main_IsNotBrowser && !Main_values.vodOffset) Main_values.vodOffset = Play_avplay.getCurrentTime() / 1000;
                PlayVod_qualityChanged();
                PlayVod_PlayerCheckRun = true;
            }
        } // else we try for too long let the listener onerror catch it
    } else {
        PlayVod_PlayerCheckCounter = 0;
        PlayVod_PlayerCheckCount = 0;
        PlayVod_PlayerCheckRun = false;
    }

    PlayVod_PlayerTime = PlayVod_currentTime;
}

function PlayVod_updateCurrentTime(currentTime) {
    PlayVod_currentTime = currentTime;

    if (!Play_IsWarning && Play_WarningDialogVisible()) Play_HideWarningDialog();
    if (PlayVod_bufferingcomplete && Play_BufferDialogVisible()) Play_HideBufferDialog();

    if (Play_isPanelShown() && !Play_BufferDialogVisible())
        PlayVod_ProgresBarrUpdate(PlayVod_currentTime / 1000, ChannelVod_DurationSeconds, !PlayVod_IsJumping);
}

function PlayVod_DropOneQuality(ConnectionDrop) {
    if (!ConnectionDrop) {
        if (PlayVod_qualityIndex < PlayVod_getQualitiesCount() - 1) PlayVod_qualityIndex++;
        else {
            PlayVod_UseHlsFallback('no-more-qualities');
            return;
        }
    }

    PlayVod_PlayerCheckCounter = 0;
    PlayVod_qualityDisplay();
    if (Main_IsNotBrowser && !Main_values.vodOffset) Main_values.vodOffset = Play_avplay.getCurrentTime() / 1000;
    PlayVod_qualityChanged();
    PlayVod_PlayerCheckRun = true;
}

function PlayVod_shutdownStream() {
    if (PlayVod_isOn) {
        PlayVod_qualities = [];
        PlayVod_qualitiesVodId = null;
        PlayVod_PreshutdownStream(true);
        Play_exitMain();
    }
}

function PlayVod_PreshutdownStream(saveOffset) {
    document.getElementById('vod_start_button').style.display = 'none';
    if (saveOffset) PlayVod_SaveVodIds();
    if (Main_IsNotBrowser) Play_offPlayer();
    Main_ShowElement('controls_holder');
    Main_ShowElement('progress_pause_holder');
    PlayVod_isOn = false;
    window.clearInterval(PlayVod_SaveOffsetId);
    window.clearInterval(PlayVod_updateStreamInfId);
    Main_values.Play_WasPlaying = 0;
    Chat_Clear();
    UserLiveFeed_Hide(true);
    Play_ClearPlayer();
    PlayVod_ClearVod();
}

function PlayVod_ClearVod() {
    document.body.removeEventListener('keydown', PlayVod_handleKeyDown);
    document.removeEventListener('visibilitychange', PlayVod_Resume);
    PlayVod_qualities = [];
    PlayVod_qualitiesVodId = null;
    PlayVod_playingUrl = '';
    PlayVod_replay = false;
    Main_values.vodOffset = 0;
    window.clearInterval(PlayVod_streamInfoTimerId);
    window.clearInterval(PlayVod_streamCheckId);
    ChannelVod_DurationSeconds = 0;
}

function PlayVod_hidePanel() {
    PlayVod_jumpCount = 0;
    PlayVod_IsJumping = false;
    PlayVod_addToJump = 0;
    Play_clearHidePanel();
    Play_ForceHidePannel();
    PlayVod_ProgresBarrUpdate(PlayVod_currentTime / 1000, ChannelVod_DurationSeconds, true);
    Main_innerHTML('progress_bar_jump_to', STR_SPACE);
    document.getElementById('progress_bar_steps').style.display = 'none';
    PlayVod_quality = PlayVod_qualityPlaying;
}

function PlayVod_showPanel(autoHide) {
    PlayVod_ProgresBarrUpdate(PlayVod_currentTime / 1000, ChannelVod_DurationSeconds, true);
    Play_clock();
    Play_CleanHideExit();
    if (autoHide) {
        PlayVod_IconsBottonResetFocus();
        PlayVod_qualityIndexReset();
        PlayVod_qualityDisplay();
        PlayVod_SetHtmlQuality('stream_quality', true);
        Play_clearHidePanel();
        PlayVod_setHidePanel();
    }
    Play_ForceShowPannel();
}

function PlayVod_IconsBottonResetFocus() {
    PlayVod_PanelY = 1;
    PlayClip_EnterPos = 0;
    Play_ReloadFocused = false;
    Play_ToLiveFocused = false;
    PlayVod_IconsBottonFocus();
}

function PlayVod_IconsBottonFocus() {
    if (PlayVod_PanelY < 0) {
        PlayVod_PanelY = 0;
        return;
    }
    Main_RemoveClass('pause_button', 'progress_bar_div_focus');
    Main_RemoveClass('reload_button', 'progress_bar_div_focus');
    Main_RemoveClass('to_live_button', 'progress_bar_div_focus');
    Main_RemoveClass('vod_start_button', 'progress_bar_div_focus');
    Main_RemoveClass('next_button', 'progress_bar_div_focus');
    Main_RemoveClass('back_button', 'progress_bar_div_focus');
    Main_RemoveClass('progress_bar_div', 'progress_bar_div_focus');

    if (!PlayVod_PanelY) {
        //progress_bar
        Main_AddClass('progress_bar_div', 'progress_bar_div_focus');
        Play_IconsRemoveFocus();
        if (PlayVod_addToJump) {
            PlayVod_jumpTime();
            document.getElementById('progress_bar_steps').style.display = 'inline-block';
        }
    } else if (PlayVod_PanelY === 1) {
        //pause/next/back buttons
        if (Play_CanGoLive() && Play_ToLiveFocused) {
            Main_AddClass('to_live_button', 'progress_bar_div_focus');
        } else if (Play_isOn && !PlayVod_isOn && !PlayClip_isOn && Play_ReloadFocused) {
            Main_AddClass('reload_button', 'progress_bar_div_focus');
        } else if (!PlayClip_EnterPos) {
            //pause
            Main_AddClass('pause_button', 'progress_bar_div_focus');
        } else if (PlayClip_EnterPos === 1) {
            //next
            Main_AddClass('next_button', 'progress_bar_div_focus');
        } else if (PlayClip_EnterPos === -1) {
            //back
            Main_AddClass(PlayVod_isOn ? 'vod_start_button' : 'back_button', 'progress_bar_div_focus');
        }

        Play_IconsRemoveFocus();
        Main_innerHTML('progress_bar_jump_to', STR_SPACE);
        document.getElementById('progress_bar_steps').style.display = 'none';
    } else if (PlayVod_PanelY === 2) {
        //botton icons
        Play_IconsAddFocus();
        Main_innerHTML('progress_bar_jump_to', STR_SPACE);
        document.getElementById('progress_bar_steps').style.display = 'none';
    }
}

function PlayVod_setHidePanel() {
    Play_PanelHideID = window.setTimeout(PlayVod_hidePanel, 5000 + PlayVod_ProgressBaroffset); // time in ms
}

function PlayVod_qualityIndexReset() {
    PlayVod_qualityIndex = 0;
    for (var i = 0; i < PlayVod_getQualitiesCount(); i++) {
        if (PlayVod_qualities[i].id === PlayVod_quality) {
            PlayVod_qualityIndex = i;
            break;
        } else if (PlayVod_qualities[i].id.indexOf(PlayVod_quality) !== -1) {
            //make shore to set a value before break out
            PlayVod_qualityIndex = i;
        }
    }
}

function PlayVod_qualityDisplay() {
    if (PlayVod_getQualitiesCount() === 1) {
        document.getElementById('control_arrow_up_' + Play_controlsQuality).style.opacity = '0';
        document.getElementById('control_arrow_down' + Play_controlsQuality).style.opacity = '0';
    } else if (!PlayVod_qualityIndex) {
        document.getElementById('control_arrow_up_' + Play_controlsQuality).style.opacity = '0.2';
        document.getElementById('control_arrow_down' + Play_controlsQuality).style.opacity = '1';
    } else if (PlayVod_qualityIndex === PlayVod_getQualitiesCount() - 1) {
        document.getElementById('control_arrow_up_' + Play_controlsQuality).style.opacity = '1';
        document.getElementById('control_arrow_down' + Play_controlsQuality).style.opacity = '0.2';
    } else {
        document.getElementById('control_arrow_up_' + Play_controlsQuality).style.opacity = '1';
        document.getElementById('control_arrow_down' + Play_controlsQuality).style.opacity = '1';
    }

    PlayVod_SetHtmlQuality('controls_name_' + Play_controlsQuality);
}

function PlayVod_SetHtmlQuality(element) {
    if (!PlayVod_qualities[PlayVod_qualityIndex] || !PlayVod_qualities[PlayVod_qualityIndex].hasOwnProperty('id')) return;

    PlayVod_quality = PlayVod_qualities[PlayVod_qualityIndex].id;

    var quality_string = '';
    if (PlayVod_quality.indexOf('source') !== -1) quality_string = PlayVod_quality.replace('source', STR_SOURCE);
    else quality_string = PlayVod_quality;

    quality_string += PlayVod_qualities[PlayVod_qualityIndex].band + PlayVod_qualities[PlayVod_qualityIndex].codec;

    Main_textContent(element, quality_string);
}

function PlayVod_getQualitiesCount() {
    return PlayVod_qualities.length;
}

function PlayVod_ProgresBarrUpdate(current_time_seconds, duration_seconds, update_bar) {
    Main_textContent('progress_bar_current_time', Play_timeS(current_time_seconds));
    if (update_bar) Play_ProgresBarrElm.style.width = (current_time_seconds / duration_seconds) * 100 + '%';
}

var PlayVod_nativeSeek = null;

function PlayVod_JumpToStart() {
    if (!PlayVod_isOn || PlayClip_isOn || Play_isEndDialogVisible()) return;
    PlayVod_TimeToJump = 0;
    if (PlayVod_jump(true) && PlayVod_useHls && Play_isNotplaying()) Play_KeyPause(2);
}

function PlayVod_ClearSavedPosition() {
    var key = '#' + Main_values.ChannelVod_vodId;
    if (PlayVod_VodIds[key]) {
        delete PlayVod_VodIds[key];
        Main_setItem('PlayVod_VodIds', JSON.stringify(PlayVod_VodIds));
    }
}

function PlayVod_CommitJump(position, fromStart) {
    PlayVod_PlayerCheckQualityChanged = false;
    PlayClip_PlayerCheckQualityChanged = false;
    if (!PlayClip_isOn) {
        PlayVod_currentTime = position * 1000;
        Main_values.vodOffset = position;
        Main_SaveValues();
        Main_values.vodOffset = 0;
        if (fromStart) PlayVod_ClearSavedPosition();
        else PlayVod_SaveVodIds();
    }
    Chat_offset = PlayVod_isOn ? position : ChannelVod_vodOffset;
    if (PlayClip_HasVOD) Chat_Init();
}

function PlayVod_jump(fromStart) {
    if (Play_BufferDialogVisible()) {
        Play_IsWarning = true;
        Play_showWarningDialog(STR_JUMP_BUFFER_WARNING);
        window.setTimeout(function () {
            Play_IsWarning = false;
            Play_HideWarningDialog();
        }, 1000);
        return;
    }

    Play_clearPause();
    if (!Play_isEndDialogVisible()) {
        var position = Math.max(PlayVod_TimeToJump, 0);
        try {
            if (PlayClip_isOn) {
                if (Play_avplay_hls_player) Play_avplay_hls_player.currentTime = position;
                PlayClip_currentTime = position * 1000;
                PlayVod_CommitJump(position, false);
            } else if (PlayVod_useHls && Play_avplay_hls_player) {
                PlayVod_SeekHls(position, fromStart);
            } else if (Main_IsNotBrowser) {
                PlayVod_SeekNative(position, fromStart);
            } else PlayVod_CommitJump(position, fromStart);
        } catch (error) {
            Play_HideWarningDialog();
            PlaybackDiagnostics('Playback operation failed');
            return;
        }
    }
    Main_innerHTML('progress_bar_jump_to', STR_SPACE);
    document.getElementById('progress_bar_steps').style.display = 'none';
    Main_innerHTML('pause_button', '<div ><i class="pause_button3d icon-pause"></i> </div>');
    PlayVod_jumpCount = 0;
    PlayVod_IsJumping = false;
    PlayVod_addToJump = 0;
    PlayVod_TimeToJump = 0;
    return true;
}

function PlayVod_SeekHls(position, fromStart) {
    var video = Play_avplay_hls_player;
    video.vodJump = null;
    video.currentTime = position;
    video.vodJump = {position: position, fromStart: fromStart};
}

function PlayVod_SeekNative(position, fromStart) {
    var seek = {attempt: Play_nativeAttempt, position: position, fromStart: !!fromStart};
    PlayVod_nativeSeek = seek;
    function isCurrent() {
        return seek === PlayVod_nativeSeek && seek.attempt === Play_nativeAttempt && PlayVod_isOn && !PlayVod_useHls;
    }
    function failed() {
        if (isCurrent()) PlayVod_UseHlsFallback('seek failed');
    }
    try {
        if (Play_isIdleOrPlaying()) Play_avplay.pause();
        Play_avplay.seekTo(Math.max(position, 1) * 1000, function () {
            if (!isCurrent()) return;
            try {
                Play_avplay.play();
            } catch (error) {
                failed();
                return;
            }
            if (!isCurrent()) return;
            PlayVod_nativeSeek = null;
            PlayVod_CommitJump(position, fromStart);
        }, failed);
    } catch (error) {
        failed();
    }
}

function PlayVod_SizeClear() {
    PlayVod_jumpCount = 0;
    PlayVod_StepsCount = 0;
    PlayVod_jumpSteps(Play_DefaultjumpTimers[1]);
}

function PlayVod_jumpSteps(duration_seconds) {
    if (PlayVod_addToJump && !PlayVod_PanelY) document.getElementById('progress_bar_steps').style.display = 'inline-block';
    if (Math.abs(duration_seconds) > 60) Main_textContent('progress_bar_steps', STR_JUMPING_STEP + duration_seconds / 60 + STR_MINUTES);
    else if (duration_seconds) Main_textContent('progress_bar_steps', STR_JUMPING_STEP + duration_seconds + STR_SECONDS);
    else Main_textContent('progress_bar_steps', STR_JUMPING_STEP + Play_DefaultjumpTimers[1] + STR_SECONDS);
}

function PlayVod_jumpTime() {
    Main_textContent(
        'progress_bar_jump_to',
        STR_JUMP_TIME +
            ' (' +
            (PlayVod_addToJump < 0 ? '-' : '') +
            Play_timeS(Math.abs(PlayVod_addToJump)) +
            ')' +
            STR_JUMP_T0 +
            Play_timeS(PlayVod_TimeToJump)
    );
}

function PlayVod_jumpStart(multiplier, duration_seconds) {
    var currentTime = 0;
    if (PlayClip_isOn && PlayClip_currentTime > 0) currentTime = PlayClip_currentTime / 1000;
    else if (PlayVod_useHls && PlayVod_isOn && Play_avplay_hls_player) currentTime = Play_avplay_hls_player.currentTime || 0;
    else if (Main_IsNotBrowser) currentTime = Play_avplay.getCurrentTime() / 1000;

    window.clearTimeout(PlayVod_SizeClearID);
    PlayVod_IsJumping = true;

    if (PlayVod_jumpCount < Play_DefaultjumpTimers.length - 1 && PlayVod_StepsCount++ % 6 === 0) PlayVod_jumpCount++;

    PlayVod_addToJump += Play_DefaultjumpTimers[PlayVod_jumpCount] * multiplier;
    PlayVod_TimeToJump = currentTime + PlayVod_addToJump;

    //hls jump/seek time in avplay is "10 base", jump/seek to 1:53:53 will jump to 1:53:50, round to show then
    if (PlayVod_isOn) PlayVod_TimeToJump = Math.floor(PlayVod_TimeToJump / 10) * 10;

    if (PlayVod_TimeToJump > duration_seconds) {
        PlayVod_addToJump = duration_seconds - currentTime - Play_DefaultjumpTimers[1];
        PlayVod_TimeToJump = currentTime + PlayVod_addToJump;
        PlayVod_jumpCount = 0;
        PlayVod_StepsCount = 0;
    } else if (PlayVod_TimeToJump < 0) {
        PlayVod_addToJump = 0 - currentTime;
        PlayVod_jumpCount = 0;
        PlayVod_StepsCount = 0;
        PlayVod_TimeToJump = 0;
    }

    PlayVod_jumpTime();
    Play_ProgresBarrElm.style.width = (PlayVod_TimeToJump / duration_seconds) * 100 + '%';
    PlayVod_jumpSteps(Play_DefaultjumpTimers[PlayVod_jumpCount] * multiplier);

    PlayVod_SizeClearID = window.setTimeout(PlayVod_SizeClear, 1000);
}

function PlayVod_SaveVodIds() {
    var time = PlayVod_currentTime / 1000;

    var vod_id = '#' + Main_values.ChannelVod_vodId; // prevent only numeric key, that makes the obj be shorted

    if (time > 300 && time < ChannelVod_DurationSeconds - 300) {
        //time too small don't save

        //delete before save to add this to the end, and prevent loose it in restorevodids
        if (PlayVod_VodIds[vod_id]) delete PlayVod_VodIds[vod_id];

        PlayVod_VodIds[vod_id] = time;
        Main_setItem('PlayVod_VodIds', JSON.stringify(PlayVod_VodIds));
    } else if (time > ChannelVod_DurationSeconds - 300 && PlayVod_VodIds[vod_id]) {
        //if ended or almost delete
        delete PlayVod_VodIds[vod_id];

        Main_setItem('PlayVod_VodIds', JSON.stringify(PlayVod_VodIds));
    }
}

function PlayVod_RestoreVodIds() {
    PlayVod_VodIds = Main_getItemJson('PlayVod_VodIds', {});

    //Prevent too big obj in storage
    var size = PlayVod_VodIdsSize();
    if (size > 250) PlayVod_CleanVodIds(size - 250);
}

function PlayVod_VodIdsSize() {
    var size = 0;
    for (var key in PlayVod_VodIds) {
        if (PlayVod_VodIds.hasOwnProperty(key)) size++;
    }
    return size;
}

function PlayVod_CleanVodIds(quantity) {
    var position = 0;
    for (var key in PlayVod_VodIds) {
        if (position < quantity) delete PlayVod_VodIds[key];
        else break;
        position++;
    }
    Main_setItem('PlayVod_VodIds', JSON.stringify(PlayVod_VodIds));
}

function Play_showVodDialog() {
    Main_HideElement('controls_holder');
    PlayVod_showPanel(false);
    Main_textContent('stream_quality', '');
    Main_innerHTML('dialog_vod_saved_text', STR_FROM + Play_timeMs(PlayVod_VodIds['#' + Main_values.ChannelVod_vodId] * 1000));
    Main_ShowElement('dialog_vod_start');
}

function Play_HideVodDialog() {
    PlayVod_hidePanel();
    Main_HideElement('dialog_vod_start');
    PlayVod_IconsResetFocus();
    window.setTimeout(function () {
        Main_ShowElement('controls_holder');
    }, 1000);
}

function Play_isVodDialogShown() {
    return Main_isElementShowing('dialog_vod_start');
}

function PlayVod_IconsResetFocus() {
    PlayVod_IconsRemoveFocus();
    PlayVod_VodPositions = 0;
    PlayVod_IconsAddFocus();
}

function PlayVod_IconsAddFocus() {
    Main_AddClass('dialog_vod_' + PlayVod_VodPositions, 'dialog_end_icons_focus');
}

function PlayVod_IconsRemoveFocus() {
    Main_RemoveClass('dialog_vod_' + PlayVod_VodPositions, 'dialog_end_icons_focus');
}

function PlayVod_DialogPressed(fromStart) {
    Play_HideVodDialog();
    Play_showBufferDialog();
    Main_ready(function () {
        if (!fromStart) {
            Main_values.vodOffset = PlayVod_VodIds['#' + Main_values.ChannelVod_vodId];
            PlayVod_currentTime = Main_values.vodOffset * 1000;
            PlayVod_ProgresBarrUpdate(Main_values.vodOffset, ChannelVod_DurationSeconds, true);
            PlayVod_PosStart();
        } else {
            delete PlayVod_VodIds['#' + Main_values.ChannelVod_vodId];
            Main_values.vodOffset = 0;
            PlayVod_Start();
        }
    });
}

function PlayVod_OpenLiveStream() {
    PlayVod_PreshutdownStream(true);
    Main_OpenLiveStream(Play_FeedPos, UserLiveFeed_ids, PlayVod_handleKeyDown);
}

function PlayVod_handleKeyDown(e) {
    if (PlayVod_state !== Play_STATE_PLAYING && !Play_isVodDialogShown()) {
        switch (e.keyCode) {
            case KEY_RETURN_Q:
            case KEY_KEYBOARD_BACKSPACE:
            case KEY_RETURN:
                if (Play_ExitDialogVisible() || Play_SingleClickExit) {
                    Play_CleanHideExit();
                    PlayVod_shutdownStream();
                } else {
                    Play_showExitDialog();
                }
                break;
            default:
                break;
        }
    } else {
        switch (e.keyCode) {
            case KEY_LEFT:
                if (UserLiveFeed_isFeedShow() && (!Play_EndFocus || !Play_isEndDialogVisible())) {
                    if (Play_FeedPos && !UserLiveFeed_loadingData) {
                        UserLiveFeed_FeedRemoveFocus();
                        Play_FeedPos--;
                        UserLiveFeed_FeedAddFocus();
                    }
                } else if (Play_isPanelShown() && !Play_isVodDialogShown()) {
                    Play_clearHidePanel();
                    if (PlayVod_PanelY === 2) Play_BottomLeftRigt(2, -1);
                    else if (!PlayVod_PanelY) {
                        PlayVod_jumpStart(-1, ChannelVod_DurationSeconds);
                        PlayVod_ProgressBaroffset = 2500;
                    } else if (PlayVod_PanelY === 1) {
                        PlayClip_EnterPos = -1;
                        PlayVod_IconsBottonFocus();
                    }
                    PlayVod_setHidePanel();
                } else if (Play_isVodDialogShown()) {
                    PlayVod_IconsRemoveFocus();
                    if (PlayVod_VodPositions) PlayVod_VodPositions--;
                    else PlayVod_VodPositions++;
                    PlayVod_IconsAddFocus();
                } else if (Play_isEndDialogVisible()) {
                    Play_EndTextClear();
                    Play_EndIconsRemoveFocus();
                    Play_Endcounter--;
                    if (Play_Endcounter < 0) Play_Endcounter = 3;
                    if (Play_Endcounter === 1) Play_Endcounter = 0;
                    Play_EndIconsAddFocus();
                } else if (!Play_isVodDialogShown()) {
                    PlayVod_showPanel(true);
                    PlayVod_PanelY = 0;
                    PlayVod_IconsBottonFocus();
                    Play_clearHidePanel();
                    PlayVod_jumpStart(-1, ChannelVod_DurationSeconds);
                    PlayVod_ProgressBaroffset = 2500;
                    PlayVod_setHidePanel();
                }
                break;
            case KEY_RIGHT:
                if (UserLiveFeed_isFeedShow() && (!Play_EndFocus || !Play_isEndDialogVisible())) {
                    if (Play_FeedPos < UserLiveFeed_GetSize() - 1 && !UserLiveFeed_loadingData) {
                        UserLiveFeed_FeedRemoveFocus();
                        Play_FeedPos++;
                        UserLiveFeed_FeedAddFocus();
                    }
                } else if (Play_isFullScreen && !Play_isPanelShown() && !Play_isEndDialogVisible()) {
                    PlayVod_showPanel(true);
                    PlayVod_PanelY = 0;
                    PlayVod_IconsBottonFocus();
                    Play_clearHidePanel();
                    PlayVod_jumpStart(1, ChannelVod_DurationSeconds);
                    PlayVod_ProgressBaroffset = 2500;
                    PlayVod_setHidePanel();
                } else if (Play_isPanelShown() && !Play_isVodDialogShown()) {
                    Play_clearHidePanel();
                    if (PlayVod_PanelY === 2) Play_BottomLeftRigt(2, 1);
                    else if (!PlayVod_PanelY) {
                        PlayVod_jumpStart(1, ChannelVod_DurationSeconds);
                        PlayVod_ProgressBaroffset = 2500;
                    } else if (PlayVod_PanelY === 1) {
                        PlayClip_EnterPos = 0;
                        PlayVod_IconsBottonFocus();
                    }
                    PlayVod_setHidePanel();
                } else if (Play_isVodDialogShown()) {
                    PlayVod_IconsRemoveFocus();
                    if (PlayVod_VodPositions) PlayVod_VodPositions--;
                    else PlayVod_VodPositions++;
                    PlayVod_IconsAddFocus();
                } else if (Play_isEndDialogVisible()) {
                    Play_EndTextClear();
                    Play_EndIconsRemoveFocus();
                    Play_Endcounter++;
                    if (Play_Endcounter > 3) Play_Endcounter = 0;
                    if (Play_Endcounter === 1) Play_Endcounter = 2;
                    Play_EndIconsAddFocus();
                } else if (!Play_isVodDialogShown()) PlayVod_showPanel(true);
                break;
            case KEY_UP:
                if (Play_isEndDialogVisible()) {
                    Play_EndTextClear();
                    document.body.removeEventListener('keydown', PlayVod_handleKeyDown, false);
                    document.body.addEventListener('keyup', Play_handleKeyUp, false);
                    Play_EndUpclear = false;
                    Play_EndUpclearCalback = PlayVod_handleKeyDown;
                    Play_EndUpclearID = window.setTimeout(Play_keyUpEnd, 250);
                } else if (Play_isPanelShown() && !Play_isVodDialogShown()) {
                    Play_clearHidePanel();
                    if (PlayVod_PanelY < 2) {
                        PlayVod_PanelY--;
                        PlayVod_IconsBottonFocus();
                    } else Play_BottomUpDown(2, 1);
                    PlayVod_setHidePanel();
                } else if (!UserLiveFeed_isFeedShow()) UserLiveFeed_ShowFeed();
                else if (UserLiveFeed_isFeedShow()) UserLiveFeed_FeedRefresh();
                else if (!Play_isVodDialogShown()) PlayVod_showPanel(true);
                break;
            case KEY_DOWN:
                if (Play_isEndDialogVisible()) Play_EndDialogUpDown();
                else if (Play_isPanelShown() && !Play_isVodDialogShown()) {
                    Play_clearHidePanel();
                    if (PlayVod_PanelY < 2) {
                        PlayVod_PanelY++;
                        PlayVod_IconsBottonFocus();
                    } else Play_BottomUpDown(2, -1);
                    PlayVod_setHidePanel();
                } else if (UserLiveFeed_isFeedShow()) UserLiveFeed_Hide();
                else if (Play_isFullScreen && Play_isChatShown()) {
                    Play_KeyChatSizeChage();
                } else if (!Play_isVodDialogShown()) PlayVod_showPanel(true);
                break;
            case KEY_ENTER:
                if (Play_isVodDialogShown()) PlayVod_DialogPressed(PlayVod_VodPositions);
                else if (Play_isEndDialogVisible()) {
                    if (Play_EndFocus) Play_EndDialogPressed(2);
                    else {
                        Play_EndDialogEnter = 2;
                        Play_EndUpclearCalback = PlayVod_handleKeyDown;
                        Play_SavePlayData();
                        Main_OpenLiveStream(Play_FeedPos, UserLiveFeed_ids, PlayVod_handleKeyDown);
                    }
                } else if (Play_isPanelShown()) {
                    Play_clearHidePanel();
                    if (!PlayVod_PanelY) {
                        if (PlayVod_addToJump) PlayVod_jump();
                    } else if (PlayVod_PanelY === 1 && PlayClip_EnterPos === -1) {
                        PlayVod_JumpToStart();
                    } else if (PlayVod_PanelY === 1) {
                        if (!Main_values.Play_ChatForceDisable) {
                            if (Play_isNotplaying()) Chat_Play(Chat_Id[0]);
                            else Chat_Pause();
                        }
                        if (!Play_isEndDialogVisible()) Play_KeyPause(2);
                    } else Play_BottomOptionsPressed(2);
                    PlayVod_setHidePanel();
                } else if (UserLiveFeed_isFeedShow()) Play_CheckIfIsLiveStart(PlayVod_OpenLiveStream);
                else PlayVod_showPanel(true);
                break;
            case KEY_RETURN_Q:
            case KEY_KEYBOARD_BACKSPACE:
            case KEY_RETURN:
                Play_KeyReturn(true);
                break;
            case KEY_PLAY:
                if (!Play_isEndDialogVisible() && Play_isNotplaying()) {
                    Play_KeyPause(2);
                    if (!Main_values.Play_ChatForceDisable) Chat_Play(Chat_Id[0]);
                }
                break;
            case KEY_PAUSE:
                if (!Play_isEndDialogVisible() && !Play_isNotplaying()) {
                    Play_KeyPause(2);
                    if (!Main_values.Play_ChatForceDisable) Chat_Pause();
                }
                break;
            case KEY_PLAYPAUSE:
            case KEY_KEYBOARD_SPACE:
                if (!Main_values.Play_ChatForceDisable) {
                    if (Play_isNotplaying()) Chat_Play(Chat_Id[0]);
                    else Chat_Pause();
                }
                if (!Play_isEndDialogVisible()) Play_KeyPause(2);
                break;
            case KEY_INFO:
            case KEY_REFRESH:
                Play_controls[Play_controlsChat].enterKey(2);
                break;
            case KEY_PG_UP:
                Play_Panelcounter = Play_controlsChatPos;
                Play_BottomUpDown(2, 1);
                Play_Panelcounter = Play_controlsDefault;
                break;
            case KEY_PG_DOWN:
                Play_Panelcounter = Play_controlsChatPos;
                Play_BottomUpDown(2, -1);
                Play_Panelcounter = Play_controlsDefault;
                break;
            case KEY_MEDIAREWIND:
                if (!Play_isPanelShown()) {
                    PlayVod_showPanel(true);
                    PlayVod_PanelY = 0;
                    PlayVod_IconsBottonFocus();
                }
                Play_clearHidePanel();
                PlayVod_jumpStart(-1, ChannelVod_DurationSeconds);
                PlayVod_ProgressBaroffset = 2500;
                PlayVod_setHidePanel();
                break;
            case KEY_MEDIAFASTFORWARD:
                if (!Play_isPanelShown()) {
                    PlayVod_showPanel(true);
                    PlayVod_PanelY = 0;
                    PlayVod_IconsBottonFocus();
                }
                Play_clearHidePanel();
                PlayVod_jumpStart(1, ChannelVod_DurationSeconds);
                PlayVod_ProgressBaroffset = 2500;
                PlayVod_setHidePanel();
                break;
            case KEY_STOP:
                Play_hideChat();
                PlayVod_shutdownStream();
                break;
            case KEY_GREEN:
                if (!Main_isReleased) {
                    Main_PrintUnicode('Reloading');
                    window.location.reload(true);
                }
                break;
            default:
                break;
        }
    }
}
