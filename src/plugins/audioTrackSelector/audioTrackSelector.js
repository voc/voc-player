import {
  Events,
  Styler,
  UICorePlugin,
  HTML5Video,
  template,
} from "@clappr/core";
import pluginHtml from "./audioTrackSelector.html?raw";
import pluginStyle from "./audioTrackSelector.scss?inline";
import { findPreferredTrack, trackLabel } from "./audioTrackSelection.mjs";

export default class AudioTrackSelector extends UICorePlugin {
  static get version() {
    return "0.1.0";
  }

  get name() {
    return "audio_track_selector";
  }
  
  get template() {
    return template(pluginHtml);
  }

  get attributes() {
    return {
      class: this.name,
      "data-audio-track-selector": "",
    };
  }

  get events() {
    return {
      "click [data-audio-track-selector-lang]": "handleLanguageSelect",
      "click [data-audio-track-selector-button]":
        "handleAudioTrackSelectorClick",
    };
  }

  get container() {
    return this.core.activeContainer
      ? this.core.activeContainer
      : this.core.mediaControl.container;
  }

  get playback() {
    return this.core.activePlayback
      ? this.core.activePlayback
      : this.core.getCurrentPlayback();
  }

  bindEvents() {
    if (Events.CORE_ACTIVE_CONTAINER_CHANGED)
      this.listenTo(
        this.core,
        Events.CORE_ACTIVE_CONTAINER_CHANGED,
        this.reload
      );
    else
      this.listenTo(
        this.core.mediaControl,
        Events.MEDIACONTROL_CONTAINERCHANGED,
        this.reload
      );

    this.listenTo(this.core, Events.CORE_READY, this.bindPlaybackEvents);
    this.listenTo(
      this.core.mediaControl,
      Events.MEDIACONTROL_RENDERED,
      this.render
    );
    this.listenTo(
      this.core.mediaControl,
      Events.MEDIACONTROL_HIDE,
      this._hideContextMenu
    );
  }

  bindPlaybackEvents() {
    this.listenTo(
      this.playback,
      Events.PLAYBACK_LEVELS_AVAILABLE,
      this._handleLevels
    );
    this.listenTo(
      this.playback,
      Events.PLAYBACK_BITRATE,
      this._handleAdaptation
    );
    this.listenTo(this.playback, Events.PLAYBACK_PLAY, this._handlePlay);
  }

  reload() {
    this.preferredLanguageApplied = false;
    this.stopListening();
    this.bindEvents();
    this.bindPlaybackEvents();
  }

  shouldRender() {
    if (!this.container) return false;
    if (!this.playback) return false;

    // Only display if we have at least 2 languages to choose from
    var hasChoice = !!(this.languages && this.languages.size > 1);

    return hasChoice;
  }

  render() {
    if (this.shouldRender()) {
      var style = Styler.getStyleFor(pluginStyle, {
        baseUrl: this.core.options.baseUrl,
      });

      this.$el.html(
        this.template({
          title: this._getTitle(),
          languages: this.languages,
        })
      );
      this.$el.append(style);
      this.core.mediaControl.$(".media-control-right-panel").append(this.el);
      this._highlightCurrentElement();
    }
    return this;
  }

  _setLanguage(language) {
    console.log("setLanguage", language);

    // custom voc dash-shaka-playback
    if (this.playback.selectAudioLanguage) {
      this.nextLanguage = language;
      this.playback.selectAudioLanguage(language);

      // hlsjs playback
    } else if (this.playback._hls) {
      const tracks = this.playback._hls.audioTracks;
      const track = tracks.find((track) => trackLabel(track, tracks) === language);
      if (!track) return;

      this.playback._hls.audioTrack = track.id;
      this.activeLanguage = language;
      this._highlightCurrentElement();

      // html5 track change
    } else if (this.playback.el.audioTracks) {
      const audioTracks = [...this.playback.el.audioTracks];
      const track = audioTracks.find((track) => trackLabel(track, audioTracks) === language);
      if (!track) return;

      track.enabled = true;
      this.activeLanguage = language;
      this._highlightCurrentElement();
    }
  }

  // Selects the audio track at the zero-based index in stream order. If the
  // stream has no track at that index, the track matching fallbackLanguage is
  // used. Applied once tracks are known.
  selectAudioTrackIndex(index, fallbackLanguage) {
    this._selectTrack({ channel: index, language: fallbackLanguage });
  }

  // Selects the first audio track whose language or name matches. Applied
  // once tracks are known.
  selectAudioTrackLanguage(language) {
    this._selectTrack({ language });
  }

  _selectTrack(preference) {
    this.trackPreference = preference;
    this.preferredLanguageApplied = false;
    this._applyPreferredTrack();
  }

  _applyPreferredTrack() {
    if (this.preferredLanguageApplied) return;

    const preference = this.trackPreference || {
      language: this.core.options.preferredAudioLanguage,
    };
    const playback = this.playback;
    const tracks = playback._hls ? playback._hls.audioTracks
      : playback.audioLanguages ? Array.from(playback.audioLanguages)
      : playback.el?.audioTracks ? Array.from(playback.el.audioTracks) : [];
    const track = findPreferredTrack(tracks, preference);
    if (!track) return;

    this.preferredLanguageApplied = true;
    if (playback._hls) {
      playback._hls.audioTrack = track.id;
      this.activeLanguage = trackLabel(track, tracks);
      this._highlightCurrentElement();
    } else if (playback.selectAudioLanguage) {
      this._setLanguage(track);
    } else {
      track.enabled = true;
      this.activeLanguage = trackLabel(track, tracks);
      this._highlightCurrentElement();
    }
  }

  _fillLanguages() {
    // custom voc dash-shaka-playback
    if (this.playback.audioLanguages) {
      this.languages = new Set(this.playback.audioLanguages);

      // hlsjs playback
    } else if (this.playback._hls) {
      const audioTracks = this.playback._hls.audioTracks;
      const currentId = this.playback._hls.audioTrack;
      const current = audioTracks.find((track) => track.id == currentId);

      this.languages = new Set(
        audioTracks.map((track) => trackLabel(track, audioTracks))
      );
      if (current) {
        this.activeLanguage = trackLabel(current, audioTracks);
      }

      // native playback
    } else if (this.playback.el.audioTracks) {
      const audioTracks = [...this.playback.el.audioTracks];
      const current = audioTracks.find((track) => track.enabled);

      this.languages = new Set(
        audioTracks.map((track) => trackLabel(track, audioTracks))
      );
      if (current) {
        this.activeLanguage = trackLabel(current, audioTracks);
      }
    }

    this._applyPreferredTrack();
    this.render();
  }

  handleLanguageSelect(event) {
    event.preventDefault();
    event.stopPropagation();

    const selected = event.target.dataset.audioTrackSelectorLang;
    this.preferredLanguageApplied = true;

    if (this.activeLanguage == selected) return false;
    this._setLanguage(selected);
    this._toggleContextMenu();
    return false;
  }

  // Handles adaptation event from shaka-playback
  _handleAdaptation(variant) {
    if (variant.language) {
      this.activeLanguage = variant.language;
      this._highlightCurrentElement();
    }
  }

  // shaka-playback knows languages on level event
  _handleLevels() {
    this._fillLanguages();
  }

  // hlsjs-playback and html5video-playback only know languages on play
  _handlePlay() {
    if (this.playback._hls || this.playback instanceof HTML5Video) {
      this._fillLanguages();
    }
  }

  handleAudioTrackSelectorClick(event) {
    this._toggleContextMenu();
  }

  _toggleContextMenu() {
    this.$(".audio_track_selector ul").toggle();
  }

  _hideContextMenu() {
    this.$(".audio_track_selector ul").hide();
  }

  _getLanguageElement(language = null) {
    if (language)
      return this.$(
        '.audio_track_selector a[data-audio-track-selector-lang="' +
          language +
          '"]'
      ).parent();
    else return this.$(".audio_track_selector a").parent();
  }

  _getButtonElement() {
    return this.$(".audio_track_selector button");
  }

  _getTitle() {
    return (this.core.options.audioTrackSelectorConfig || {}).title;
  }

  _highlightCurrentElement() {
    if (!this.activeLanguage) return;
    this._getLanguageElement().removeClass("current");
    this._getLanguageElement(this.activeLanguage).addClass("current");
    this._getButtonElement().text(this.activeLanguage);
  }
}
